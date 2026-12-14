import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {enroll} from './checkpoint.mjs';
import {materialize,unpack} from './stateless.mjs';
import {restore} from './recover.mjs';
import {history} from './history.mjs';

const file=fileURLToPath(new URL('link.json',import.meta.url));
const proof=fileURLToPath(new URL('finality.json',import.meta.url));
const beacon='0xf89c36985e444f5969e2866fdc10ca61834c8cdc2c3f4e1920154f984bc7a643';
const pins=[
  [12332195,'12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73',101,4,
    'b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd'],
  [12333044,'9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d',114,3,
    '659c6370228ea87041b4f4f4f105db8eb65ed3db99ed9ccd7c2af035e32c76a7']
];
const base=process.env.CAW_ONBOARD_INPUTS;
const offline={skip:!base && 'supply extracted historical inputs via CAW_ONBOARD_INPUTS'};
const workspace=t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-unpack-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
};

test('rebuild without a fixture registry, RPC answers or original block bodies',offline,async t=>{
  const dir=workspace(t);
  const receipt=join(dir,'observation');
  const {receiptSha256:fingerprint}=await enroll(file,beacon,receipt,'observe');
  for(const [block,digest,ok,failed,reads] of pins){
    const finality=join(base,'stateless',block+'.json');
    const input=join(base,'stateless',block+'.ssz');
    const destination=join(dir,String(block));
    const body=readFileSync(input);
    const {execution}=JSON.parse(readFileSync(finality));
    assert.equal(createHash('sha256').update(body).digest('hex'),digest);
    for(const offset of [0,2,10,18+8]){
      const bad=Buffer.from(body);
      bad[offset]^=1;
      assert.throws(()=>unpack(bad,execution));
    }
    const run=hash=>materialize(file,receipt,fingerprint,finality,input,hash,destination);
    await assert.rejects(run('0'.repeat(64)));
    const report=await run(digest);
    assert.deepEqual([report.block,report.successful,report.reverted],[block,ok,failed]);
    const options={file,receipt,fingerprint,block,archives:[destination]};
    const answer=await restore(options);
    assert.equal(answer.transcriptSha256,reads);
    assert.equal(answer.summary.beaconStorageVerified,true);
    // The proof loader must ignore old transcripts and refuse an incomplete witness.
    writeFileSync(join(destination,'beacon-reads.json'),'[]');
    writeFileSync(join(destination,'witness.json'),'{}');
    await assert.rejects(restore(options),/No complete archive/);
  }
});

test('committee bootstrap, 337 rotations, historical finality and signature rejection',offline,async t=>{
  const dir=workspace(t);
  const original=join(base,'history');
  const result=await history(original,proof,file);
  assert.equal(result.Beacon,beacon);
  assert.equal(result.Rotations,337);
  assert.equal(result.Participants,495);
  assert.equal(result.initialTrustEstablished,false);
  // Alter the final signature so the verifier consumes the entire input.
  // An early process exit can otherwise give the producer a broken pipe.
  const changed=JSON.parse(readFileSync(proof));
  changed.update.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96);
  const path=join(dir,'changed.json');
  writeFileSync(path,JSON.stringify(changed));
  await assert.rejects(history(original,path,file),err=>
    err.status===1 && err.stderr?.toString().includes('Incomplete Sepolia committee chain'));
});
