// Negative controls on a privately generated history copy, no network.
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {list} from '../archive-recovery/periods.mjs';
import {anchor} from '../onboard/history.mjs';
import {reopen,schedule} from './stitch.mjs';
import {verify} from './witness.mjs';

const [input,digest,...extra]=process.argv.slice(2);
assert(input&&digest&&!extra.length);
const point='85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5';
const id=(dir,pin=digest)=>'rotations-v1:'+pin+':'+resolve(dir);
const first=path=>verify('reference-lineage/checkpoint','source.json',path,point,false);
const original=reopen(id(input)),read=original.checked;
assert.equal(original.manifest,digest);
const ok=await first(id(input));
assert(ok.signaturesAgree&&ok.geth.alternateHistory===digest);
assert.throws(()=>reopen(id(input,(digest[0]==='1'?'2':'1')+digest.slice(1))),/rotation evidence/);
const scratch=mkdtempDisposableSync(join(tmpdir(),'caw-agreement-'));
try{
  const changed='1102.json',path=scratch.path;
  for(const {file} of list(anchor))if(file!==changed)writeFileSync(join(path,file),read(file),{mode:0o600,flag:'wx'});
  const bfile=join(path,changed);
  const mutate=fn=>{
    const rows=decode(read(changed));
    fn(rows);
    writeFileSync(bfile,JSON.stringify(rows),{mode:0o600});
  };
  assert.throws(()=>reopen(id(path)),/ENOENT/);
  mutate(rows=>rows.splice(1,1));
  assert.throws(()=>reopen(id(path)),/incomplete period/);
  mutate(rows=>rows[1].data.next_sync_committee=rows[0].data.next_sync_committee);
  assert.throws(()=>reopen(id(path)),/different committee sequence/);
  // A repackaged batch can preserve all 339 committee identities. Keep
  // those fields and put a real signature from the wrong period in it.
  mutate(rows=>rows[1].data.sync_aggregate=rows[0].data.sync_aggregate);
  assert.throws(()=>reopen(id(path)),/changed rotation/);
  const repacked=schedule(name=>snapshot(join(path,name)));
  assert.equal(repacked.committees,original.committees);
  assert.notEqual(repacked.manifest,digest);
  await assert.rejects(first(id(path,repacked.manifest)),err=>
    err.status===1&&/Incomplete Sepolia committee chain/.test(String(err.stderr)));
  console.log(JSON.stringify({schema:'caw/sepolia/mixed-committee-controls/1',
    originalAccepted:true,checkpoint:ok.checkpoint,rotations:ok.geth.periods,
    changedOutsidePinRefused:true,missingFileRefused:true,missingPeriodRefused:true,
    wrongCommitteeRefused:true,changedBytesRefused:true,
    wrongSignatureWithUpdatedPinRefusedByGeth:true,originalManifest:digest,
    independentCustody:false,initialTrustEstablished:false,signingEnabled:false},null,2));
}finally{scratch.remove()}
