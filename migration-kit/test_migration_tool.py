import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import migration_tool as tool

class SafetyTests(unittest.TestCase):
    def target(self, ref='abcdefghijklmnopqrst'):
        return {'TARGET_PROJECT_REF':ref,'TARGET_PGHOST':f'db.{ref}.supabase.co','TARGET_PGPORT':'5432','TARGET_PGUSER':'postgres','TARGET_PGDATABASE':'postgres'}
    def test_blocks_original_source_even_with_matching_host(self):
        ref='abcdefghijklmnopqrst'
        with self.assertRaises(tool.SafetyError):tool.guard_identity(self.target(ref),hashlib.sha256(ref.encode()).hexdigest())
    def test_requires_target_identity_not_ambient_pg_variables(self):
        with self.assertRaises(tool.SafetyError):tool.guard_identity({'PGHOST':'some-server','PGUSER':'postgres'},'unrelated')
    def test_rejects_host_project_mismatch(self):
        value=self.target();value['TARGET_PGHOST']='db.uvwxyzabcdefghijklmn.supabase.co'
        with self.assertRaises(tool.SafetyError):tool.guard_identity(value,'unrelated')
    def test_rejects_transaction_pooler_port(self):
        value=self.target();value['TARGET_PGPORT']='6543'
        with self.assertRaises(tool.SafetyError):tool.guard_identity(value,'unrelated')
    def test_accepts_exact_direct_target(self):
        self.assertEqual(tool.guard_identity(self.target(),'unrelated'),'abcdefghijklmnopqrst')
    def test_session_pooler_requires_ref_in_username(self):
        value=self.target();value['TARGET_PGHOST']='aws-0-us-east-1.pooler.supabase.com';value['TARGET_PGUSER']='postgres.abcdefghijklmnopqrst'
        self.assertEqual(tool.guard_identity(value,'unrelated'),'abcdefghijklmnopqrst')
        value['TARGET_PGUSER']='postgres'
        with self.assertRaises(tool.SafetyError):tool.guard_identity(value,'unrelated')
    def test_nonempty_destination_cannot_be_restored(self):
        for field in ['application_tables','auth_users','storage_objects']:
            value=dict.fromkeys(['application_tables','auth_users','storage_objects'],0);value[field]=1
            with self.assertRaises(tool.SafetyError):tool.assert_empty(value)
    def test_missing_empty_target_evidence_is_rejected(self):
        with self.assertRaises(tool.SafetyError):tool.assert_empty({})
    def test_empty_target_passes_without_deleting_anything(self):
        tool.assert_empty(dict.fromkeys(['application_tables','auth_users','storage_objects'],0))
    def test_empty_and_json_exports_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'input'
            for data in [b'',b'{"kind":"superadmin-network-backup","sales":[]}']:
                p.write_bytes(data)
                with self.assertRaises(tool.SafetyError):tool.inspect_export(p)
    def test_inspect_does_not_claim_auth_or_restore_compatibility(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fixture.sql';p.write_bytes(b'-- PostgreSQL database dump\n-- test fixture only\n')
            value=tool.inspect_export(p)
            self.assertEqual(value['format'],'sql');self.assertFalse(value['auth_coverage_verified']);self.assertFalse(value['destination_compatibility_verified'])
    def test_format_detection_uses_content_not_extension(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fixture.backup';p.write_bytes(b'-- PostgreSQL database dump\n')
            self.assertEqual(tool.inspect_export(p)['format'],'sql')
            p.write_bytes(b'PGDMP'+bytes(100));self.assertEqual(tool.inspect_export(p)['format'],'custom')
    def test_gzip_export_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fixture.gz'
            with gzip.open(p,'wb') as out:out.write(b'-- PostgreSQL database dump\n')
            self.assertTrue(tool.inspect_export(p)['gzip'])
    def test_changed_file_is_rejected_after_plan_approval(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fixture.sql';p.write_bytes(b'-- PostgreSQL database dump\n')
            value=tool.inspect_export(p)
            plan={'version':1,'provider':'lovable-cloud-official-export','reviewed_by_owner':True,'mode':'new-empty-external-project-only','scope':['database','schema','auth','storage_metadata'],'artifact':value}
            q=Path(tmp)/'plan.json';q.write_text(json.dumps(plan));p.write_bytes(b'-- PostgreSQL database dump\n-- modified\n')
            with self.assertRaises(tool.SafetyError):tool.load_plan(q)
    def test_unreviewed_or_partial_plan_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'plan.json';p.write_text(json.dumps({'version':1,'reviewed_by_owner':False}))
            with self.assertRaises(tool.SafetyError):tool.load_plan(p)
    def test_identifier_escaping(self):
        self.assertEqual(tool.quote_identifier('a"b'),'"a""b"')
    def test_sql_cannot_reconnect_or_execute_local_commands(self):
        import io
        for sql in [b'\\connect unsafe\n',b'\\! unsafe\n',b'CREATE DATABASE unsafe;\n']:
            with self.assertRaises(tool.SafetyError):tool.validate_sql_stream(io.BytesIO(sql))
    def test_copy_data_is_not_executed_as_psql_commands(self):
        import io
        tool.validate_sql_stream(io.BytesIO(b'COPY public.fixture (value) FROM stdin;\n\\N\n\\\\connect fixture\n\\.\n'))
    def test_private_reports_cannot_be_written_into_source_package(self):
        with self.assertRaises(tool.SafetyError):tool.write_json(tool.ROOT/'forbidden.private.json',{'fixture':True})
    def test_unsafe_storage_traversal_rejected(self):
        spec=importlib.util.spec_from_file_location('karti_storage_tool',Path(__file__).parent/'storage/storage_tool.py')
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'files';root.mkdir();secret=Path(tmp)/'outside';secret.write_text('fixture')
            with self.assertRaises(tool.SafetyError):module.local_file(root,'../outside')
    def test_command_failure_never_prints_sensitive_database_output(self):
        import subprocess
        with patch.object(tool.shutil,'which',return_value='/fixture/psql'),patch.object(tool.subprocess,'run',return_value=subprocess.CompletedProcess([],1,stdout='',stderr='fixture-sensitive-row')):
            with self.assertRaises(tool.SafetyError) as exc:tool.command(['psql'],{})
        self.assertNotIn('fixture-sensitive-row',str(exc.exception))

if __name__=='__main__':unittest.main()
