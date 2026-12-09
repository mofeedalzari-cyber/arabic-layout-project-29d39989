#!/usr/bin/env python3
"""Imports owner-downloaded files into the approved EXTERNAL target only."""
import argparse
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import sys
import urllib.error
import urllib.parse
import urllib.request
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from migration_tool import SafetyError, digest, guard_identity, read_json, timestamp, write_json, ROOT

MAX_LOCAL_FILE = 100 * 1024 * 1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise SafetyError('Redirect rejected; no credentials forwarded.')

def local_file(root, relative):
    root = Path(root).resolve()
    item = (root / relative).resolve()
    if not item.is_relative_to(root) or not item.is_file() or item.is_symlink():
        raise SafetyError('Missing file or unsafe path in Storage manifest.')
    return item

def inventory(args):
    root = Path(args.root).resolve()
    objects=[]
    for file in sorted(root.rglob('*')):
        if file.is_symlink():
            raise SafetyError('Symlinks are not accepted in Storage input.')
        if not file.is_file():continue
        relative=file.relative_to(root)
        if len(relative.parts)<2:
            raise SafetyError('Storage files must use bucket/path layout, preserving original names.')
        bucket=relative.parts[0]
        if not bucket or bucket in ['.', '..']:raise SafetyError('Invalid bucket path.')
        objects.append({'bucket':bucket,'path':'/'.join(relative.parts[1:]),'relative_file':relative.as_posix(),'bytes':file.stat().st_size,'sha256':digest(file),'content_type':mimetypes.guess_type(file.name)[0] or 'application/octet-stream'})
    if not objects:raise SafetyError('No Storage files supplied; empty input is not a successful export.')
    write_json(args.output,{'version':1,'created_at_utc':timestamp(),'origin':'owner-downloaded-storage-files','original_remote_paths_verified_by_owner':False,'metadata_and_policies_verified':False,'objects':objects})
    print('Local file hashes inventoried. Original remote paths/metadata still require owner review.')

def target():
    ref=guard_identity(os.environ,read_json(ROOT/'source-guard.json')['source_project_fingerprint_sha256'])
    key=os.environ.get('TARGET_STORAGE_PUBLISHABLE_KEY','')
    token=os.environ.get('TARGET_STORAGE_ACCESS_TOKEN','')
    if not key or not token:raise SafetyError('An authorized target user session and target publishable key are required.')
    return ref,f'https://{ref}.supabase.co',{'apikey':key,'Authorization':'Bearer '+token}

def request(url,headers,method='GET',data=None):
    opener=urllib.request.build_opener(NoRedirect)
    req=urllib.request.Request(url,headers=headers,method=method,data=data)
    try:
        return opener.open(req,timeout=120)
    except urllib.error.HTTPError as error:
        raise SafetyError(f'Target Storage request rejected (HTTP {error.code}); no existing file is overwritten.') from None

def transfer(args):
    ref,base,headers=target()
    manifest=read_json(args.manifest)
    if manifest.get('version')!=1 or not manifest.get('objects'):
        raise SafetyError('A nonempty reviewed Storage manifest is required.')
    objects=manifest['objects']
    for item in objects:
        file=local_file(args.root,item['relative_file'])
        if file.stat().st_size!=item['bytes'] or digest(file)!=item['sha256']:
            raise SafetyError('A local file changed after its manifest was created.')
        if file.stat().st_size>MAX_LOCAL_FILE:
            raise SafetyError('Files over 100 MiB require an approved streaming/resumable destination uploader; do not report them restored.')
        if not item['path'] or '..' in item['path'].split('/') or item['path'].startswith('/'):
            raise SafetyError('Unsafe remote object path.')
    if args.operation=='upload' and not args.execute:
        print('Local manifest checks passed. No upload executed.')
        return
    if args.operation=='upload' and (args.approve_target!=ref or not args.ack_original_paths or not args.ack_metadata_restored):
        raise SafetyError('Explicit target, original-path and restored-metadata approval are required.')
    with request(base+'/auth/v1/user',headers) as response:
        user=json.load(response)
    if not user.get('id'):raise SafetyError('Target session could not be verified.')
    # Existing buckets must already have been recreated and privacy reviewed on target.
    for bucket in sorted({item['bucket'] for item in objects}):
        with request(base+'/storage/v1/bucket/'+urllib.parse.quote(bucket,safe=''),headers) as response:
            data=json.load(response)
        if data.get('id')!=bucket:raise SafetyError('Target bucket mismatch.')
    results=[]
    for item in objects:
        suffix=urllib.parse.quote(item['bucket'],safe='')+'/'+urllib.parse.quote(item['path'],safe='/')
        if args.operation=='upload':
            file=local_file(args.root,item['relative_file'])
            with request(base+'/storage/v1/object/'+suffix,{**headers,'Content-Type':item['content_type'],'x-upsert':'false'},'POST',file.read_bytes()) as response:
                response.read()
        h=hashlib.sha256();size=0
        with request(base+'/storage/v1/object/authenticated/'+suffix,headers) as response:
            for block in iter(lambda:response.read(1024*1024),b''):
                h.update(block);size+=len(block)
        good=size==item['bytes'] and h.hexdigest()==item['sha256']
        results.append({'bucket':item['bucket'],'path':item['path'],'bytes_match':size==item['bytes'],'sha256_match':h.hexdigest()==item['sha256']})
        if not good:
            write_json(args.output,{'verified_at_utc':timestamp(),'storage_bytes_verified':False,'objects':results,'migration_success':False})
            raise SafetyError('Target file checksum mismatch. No migration success is claimed.')
    write_json(args.output,{'verified_at_utc':timestamp(),'storage_bytes_verified':True,'metadata_and_rls_verified':False,'objects':results,'migration_success':False})
    print('Destination file bytes checked. Bucket privacy, object ownership and RLS still need acceptance tests.')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    subs=parser.add_subparsers(dest='operation',required=True)
    p=subs.add_parser('inventory');p.add_argument('--root',required=True);p.add_argument('--output',required=True)
    for op in ['upload','verify']:
        p=subs.add_parser(op);p.add_argument('--root',required=True);p.add_argument('--manifest',required=True);p.add_argument('--output',required=True)
        if op=='upload':
            p.add_argument('--execute',action='store_true');p.add_argument('--approve-target');p.add_argument('--ack-original-paths',action='store_true');p.add_argument('--ack-metadata-restored',action='store_true')
    args=parser.parse_args()
    try:
        inventory(args) if args.operation=='inventory' else transfer(args)
    except (SafetyError,OSError,ValueError,KeyError,urllib.error.URLError):
        print('Storage operation blocked/failed. No complete Storage restore or migration is claimed.',file=sys.stderr)
        return 2
    return 0
if __name__=='__main__':sys.exit(main())
