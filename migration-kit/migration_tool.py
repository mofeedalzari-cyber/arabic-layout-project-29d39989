#!/usr/bin/env python3
"""Owner-run destination tooling; never exports the source database."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent

class SafetyError(Exception):
    pass

def timestamp():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')

def digest(path):
    result = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(block)
    return result.hexdigest()

def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))

def write_json(path, value):
    path = Path(path).expanduser().resolve()
    if path == ROOT or ROOT in path.parents:
        raise SafetyError('Write private reports and plans outside the migration/source package.')
    if any((parent / '.git').exists() for parent in path.parents):
        raise SafetyError('Do not write private migration reports or plans into a Git working tree.')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    try:
        path.chmod(0o600)
    except OSError:
        pass

def guard_identity(config, source_fingerprint):
    ref = config.get('TARGET_PROJECT_REF', '')
    if not re.fullmatch(r'[a-z0-9]{20}', ref):
        raise SafetyError('Set the exact external target project reference.')
    if hashlib.sha256(ref.encode()).hexdigest() == source_fingerprint:
        raise SafetyError('Blocked: the current production project is not a destination.')
    host = config.get('TARGET_PGHOST', '').lower()
    user = config.get('TARGET_PGUSER', '')
    direct = host == f'db.{ref}.supabase.co' and user == 'postgres'
    pooler = bool(re.fullmatch(r'aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com', host)) and user == f'postgres.{ref}'
    if not (direct or pooler):
        raise SafetyError('Target host/user does not identify the approved external project.')
    if config.get('TARGET_PGPORT', '') != '5432':
        raise SafetyError('Only direct or session-pooler port 5432 is allowed.')
    if config.get('TARGET_PGDATABASE', '') != 'postgres':
        raise SafetyError('The target database must be explicitly set to postgres.')
    return ref

def target_environment():
    guard = read_json(ROOT / 'source-guard.json')
    ref = guard_identity(os.environ, guard['source_project_fingerprint_sha256'])
    passfile = Path(os.environ.get('TARGET_PGPASSFILE', '')).expanduser()
    if not passfile.is_file():
        raise SafetyError('Supply a private TARGET_PGPASSFILE, outside this package and Git.')
    if os.name != 'nt' and passfile.stat().st_mode & 0o077:
        raise SafetyError('Password file must have permissions 0600.')
    root_cert = os.environ.get('TARGET_PGSSLROOTCERT', '')
    if not root_cert:
        raise SafetyError('Set TARGET_PGSSLROOTCERT to the approved CA certificate or system (supported libpq).')
    env = {k: v for k, v in os.environ.items() if not k.startswith('PG')}
    for name in ['HOST', 'PORT', 'USER', 'DATABASE']:
        env['PG' + name] = os.environ['TARGET_PG' + name]
    env['PGPASSFILE'] = str(passfile.resolve())
    env['PGSSLMODE'] = 'verify-full'
    env['PGSSLROOTCERT'] = root_cert
    env['PGCONNECT_TIMEOUT'] = '15'
    env['PGAPPNAME'] = 'karti_migration_owner_tool'
    return ref, env

def command(argv, env):
    if not shutil.which(argv[0]):
        raise SafetyError(f'Required program missing: {argv[0]}')
    result = subprocess.run(argv, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if result.returncode:
        # PostgreSQL errors can contain row contents: never echo them or persist them.
        raise SafetyError(f'{argv[0]} failed (exit {result.returncode}); no successful import is claimed. Diagnose privately on the isolated target.')
    return result.stdout.strip()

def query(sql, env):
    return command(['psql', '-X', '--no-password', '-qAt', '--set=ON_ERROR_STOP=on', '--set=VERBOSITY=sqlstate', '-c', sql], env)

def validate_sql_stream(stream):
    copying = False
    for raw in stream:
        line = raw.decode('utf-8', errors='replace').strip()
        if copying:
            if line == '\\.':
                copying = False
            continue
        if re.match(r'^COPY\b.*\bFROM\s+stdin\s*;', line, re.I):
            copying = True
            continue
        if line.startswith('\\') and not re.match(r'^\\(?:unrestrict|restrict)\s+[a-zA-Z0-9]+$', line):
            raise SafetyError('SQL contains an unreviewed psql command that could change destination or execute local commands.')
        if re.match(r'^(?:CREATE|DROP)\s+DATABASE\b|^ALTER\s+SYSTEM\b', line, re.I):
            raise SafetyError('Database switching/creation or system-wide configuration is not allowed by the destination importer.')
    if copying:
        raise SafetyError('Truncated SQL COPY data is not accepted.')

def inspect_export(path):
    path = Path(path).resolve()
    if not path.is_file() or not path.stat().st_size:
        raise SafetyError('A nonempty official export file is required.')
    with path.open('rb') as stream:
        compressed = stream.read(2) == b'\x1f\x8b'
    opener = gzip.open if compressed else open
    with opener(path, 'rb') as stream:
        header = stream.read(65536)
    if header.startswith(b'PGDMP'):
        kind = 'custom'
    elif b'PostgreSQL database dump' in header or b'-- Dumped from database version' in header:
        kind = 'sql'
    else:
        raise SafetyError('Unrecognized export. JSON/network exports and arbitrary files are not accepted.')
    if kind == 'sql':
        with opener(path, 'rb') as stream:
            validate_sql_stream(stream)
    return {'file': str(path), 'sha256': digest(path), 'bytes': path.stat().st_size, 'format': kind, 'gzip': compressed, 'inspected_at_utc': timestamp(), 'auth_coverage_verified': False, 'destination_compatibility_verified': False}

def prepare_plan(args):
    info = inspect_export(args.export)
    if args.approved_sha256 != info['sha256']:
        raise SafetyError('The approved hash must exactly match the inspected official export.')
    if not (args.official_export and args.auth_reviewed and args.schema_reviewed and args.compatibility_reviewed):
        raise SafetyError('Official provenance, full Auth/schema coverage and destination compatibility require explicit owner review.')
    plan = {'version': 1, 'provider': 'lovable-cloud-official-export', 'reviewed_by_owner': True, 'mode': 'new-empty-external-project-only', 'postgres_major': 17, 'scope': ['database', 'schema', 'auth', 'storage_metadata'], 'storage_files_included': False, 'artifact': info, 'created_at_utc': timestamp()}
    write_json(args.output, plan)
    print('Reviewed import plan written. This is not a completed restore or proof of recoverability.')

def load_plan(path):
    plan = read_json(path)
    if plan.get('version') != 1 or plan.get('provider') != 'lovable-cloud-official-export' or plan.get('reviewed_by_owner') is not True or plan.get('mode') != 'new-empty-external-project-only':
        raise SafetyError('A reviewed, official-export import plan is required.')
    if set(plan.get('scope', [])) != {'database', 'schema', 'auth', 'storage_metadata'}:
        raise SafetyError('The plan does not cover all required database/Auth/schema scope.')
    artifact = plan.get('artifact', {})
    current = inspect_export(artifact.get('file', ''))
    if current['sha256'] != artifact.get('sha256') or current['format'] != artifact.get('format'):
        raise SafetyError('Export changed since the approved plan.')
    return plan, current

def assert_empty(value):
    if any(int(value.get(k, -1)) != 0 for k in ('application_tables', 'auth_users', 'storage_objects')):
        raise SafetyError('Target is not empty. No tables are dropped and no existing target records are overwritten.')

def preflight(env):
    value = json.loads(query("SELECT json_build_object('application_tables',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.objid=c.oid AND d.deptype='e')),'auth_users',(SELECT count(*) FROM auth.users),'storage_objects',(SELECT count(*) FROM storage.objects),'server_major',current_setting('server_version_num')::integer/10000)", env))
    assert_empty(value)
    if int(value.get('server_major', 0)) != 17:
        raise SafetyError('This source was inventoried on PostgreSQL 17; review a different target major version separately.')
    return value

def restore(args):
    plan, info = load_plan(args.plan)
    ref, env = target_environment()
    state = preflight(env)
    if not args.execute:
        print('Read-only preflight passed. No import executed. Use explicit approval flags only after owner approval.')
        return
    if args.approve_target != ref or args.approve_sha256 != info['sha256'] or not args.ack_new_empty_project:
        raise SafetyError('Explicit target, artifact hash and empty-project approval are all required.')
    with tempfile.TemporaryDirectory(prefix='karti-import-') as tmp:
        export_path = Path(info['file'])
        if info['gzip']:
            unpacked = Path(tmp) / 'official-export'
            with gzip.open(export_path, 'rb') as src, unpacked.open('wb') as dst:
                shutil.copyfileobj(src, dst)
            unpacked.chmod(0o600)
            export_path = unpacked
        if info['format'] == 'custom':
            command(['pg_restore', '--single-transaction', '--exit-on-error', '--dbname=postgres', str(export_path)], env)
        else:
            command(['psql', '-X', '--no-password', '--set=ON_ERROR_STOP=on', '--set=VERBOSITY=sqlstate', '--single-transaction', '--file', str(export_path)], env)
    write_json(args.receipt, {'import_command_completed': True, 'migration_success': False, 'artifact_sha256': info['sha256'], 'completed_at_utc': timestamp(), 'target_identity_fingerprint_sha256': hashlib.sha256(ref.encode()).hexdigest(), 'requires': ['row/UUID/financial comparison', 'Storage file restore', 'Auth login with existing passwords', 'network isolation tests', 'integration tests', 'owner cutover approval']})
    print('Import command completed on the isolated target. Migration is NOT declared successful; run verification and acceptance tests.')

def quote_identifier(value):
    return '"' + value.replace('"', '""') + '"'

def foreign_key_checks(env):
    sql = """SELECT coalesce(json_agg(x),'[]'::json) FROM (
    SELECT c.conname AS name,n.nspname AS child_schema,t.relname AS child_table,pn.nspname AS parent_schema,pt.relname AS parent_table,
    ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(att,ord) JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.att ORDER BY k.ord) AS child_columns,
    ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(att,ord) JOIN pg_attribute a ON a.attrelid=pt.oid AND a.attnum=k.att ORDER BY k.ord) AS parent_columns
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_class pt ON pt.oid=c.confrelid JOIN pg_namespace pn ON pn.oid=pt.relnamespace
    WHERE c.contype='f' AND n.nspname='public' ORDER BY c.conname) x"""
    result = {}
    for fk in json.loads(query(sql, env)):
        pairs = list(zip(fk['child_columns'], fk['parent_columns']))
        if not pairs:
            raise SafetyError('Invalid foreign key metadata.')
        child = '.'.join(map(quote_identifier, [fk['child_schema'], fk['child_table']]))
        parent = '.'.join(map(quote_identifier, [fk['parent_schema'], fk['parent_table']]))
        join = ' AND '.join('p.' + quote_identifier(b) + '=c.' + quote_identifier(a) for a,b in pairs)
        present = ' AND '.join('c.' + quote_identifier(a) + ' IS NOT NULL' for a,b in pairs)
        count = query(f'SELECT count(*) FROM {child} c WHERE {present} AND NOT EXISTS(SELECT 1 FROM {parent} p WHERE {join})', env)
        result[f"{fk['child_schema']}.{fk['child_table']}.{fk['name']}"] = int(count)
    return result

def verify(args):
    ref, env = target_environment()
    observed = json.loads(query((ROOT / 'verification/snapshot.sql').read_text(), env))
    expected = read_json(args.baseline) if args.baseline else None
    differences = []
    if expected:
        for group in ['tables', 'totals']:
            for name in sorted(set(expected.get(group, {})) | set(observed.get(group, {}))):
                a = expected.get(group, {}).get(name)
                b = observed.get(group, {}).get(name)
                if a is None or b is None or str(a) != str(b):
                    differences.append({'group':group, 'name':name, 'source':a, 'target':b})
    fk = foreign_key_checks(env)
    report = {'verified_at_utc': timestamp(), 'target_identity_fingerprint_sha256':hashlib.sha256(ref.encode()).hexdigest(), 'source_baseline_supplied': expected is not None, 'source_baseline_is_export_time': bool(expected and expected.get('export_time_verified')), 'observed':observed, 'differences':differences, 'foreign_key_orphans':fk, 'database_counts_and_totals_match': bool(expected) and not differences, 'uuid_set_equality_verified': False, 'schema_function_policy_equivalence_verified': False, 'auth_existing_password_login_verified': False, 'network_isolation_verified': False, 'storage_bytes_verified': False, 'integration_tests_verified': False, 'migration_success': False}
    write_json(args.output, report)
    print('Read-only comparison report written. No end-to-end migration success is claimed.')
    if not expected or differences or any(fk.values()) or not expected.get('export_time_verified'):
        raise SafetyError('Verification incomplete or differences found; review the private report before proceeding.')

def parser():
    root = argparse.ArgumentParser(description=__doc__)
    sub = root.add_subparsers(dest='operation', required=True)
    p = sub.add_parser('inspect'); p.add_argument('--export', required=True); p.add_argument('--output', required=True)
    p = sub.add_parser('prepare-plan'); p.add_argument('--export',required=True);p.add_argument('--output',required=True);p.add_argument('--approved-sha256',required=True)
    for flag in ['official-export','auth-reviewed','schema-reviewed','compatibility-reviewed']: p.add_argument('--'+flag, action='store_true')
    p = sub.add_parser('restore');p.add_argument('--plan',required=True);p.add_argument('--execute',action='store_true');p.add_argument('--approve-target');p.add_argument('--approve-sha256');p.add_argument('--ack-new-empty-project',action='store_true');p.add_argument('--receipt',default='import-receipt.private.json')
    p = sub.add_parser('verify');p.add_argument('--baseline');p.add_argument('--output',default='verification.private.json')
    return root

def main():
    args = parser().parse_args()
    try:
        if args.operation == 'inspect':
            write_json(args.output, inspect_export(args.export)); print('Artifact inspected locally; no database accessed and no recoverability claimed.')
        elif args.operation == 'prepare-plan': prepare_plan(args)
        elif args.operation == 'restore': restore(args)
        else: verify(args)
    except (SafetyError, OSError, ValueError, KeyError, gzip.BadGzipFile):
        print('Operation blocked or failed. No backup/restore success is claimed. Check required inputs, private file permissions, approvals and isolated-target compatibility.', file=sys.stderr)
        return 2
    return 0

if __name__ == '__main__':
    sys.exit(main())
