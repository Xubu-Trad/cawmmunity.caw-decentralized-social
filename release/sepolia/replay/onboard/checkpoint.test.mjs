import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {enroll,pinned,statement} from './checkpoint.mjs';
import {restore} from './recover.mjs';

const file=fileURLToPath(new URL('link.json',import.meta.url));
const beacon='0xf89c36985e444f5969e2866fdc10ca61834c8cdc2c3f4e1920154f984bc7a643';
const execution='0x8b970326663d654d24427afb5704ff7e20ce524c0a487b301e7652f0b790bf37';
const checkpoint=11792544;
const start=1655733600+12*checkpoint;
const root=process.env.CAW_ONBOARD_ARCHIVES;
const archive={skip:!root && 'set CAW_ONBOARD_ARCHIVES to the two independent block directories'};
const setup=t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return join(dir,'receipt');
};
const sample=(link,mode)=>[link.checkpoint,link.execution,mode];
const publicHex=k=>k.export({format:'der',type:'spki'}).subarray(-32).toString('hex');

test('separate publisher key, chain-bound statement, exact link and persistent fingerprint',async t=>{
  t.mock.method(Date,'now',()=>1000*(start+900));
  const receipt=setup(t);
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const key=publicHex(publicKey);
  const bytes=statement({beacon,execution,checkpoint});
  const sig=sign(null,bytes,privateKey).toString('hex');
  const publish=(k,s)=>enroll(file,beacon,receipt,'publisher',k,s);
  await assert.rejects(publish(publicHex(generateKeyPairSync('ed25519').publicKey),sig));
  await assert.rejects(publish(key,sign(null,Buffer.from(bytes.toString().replace('11155111','1')),privateKey).toString('hex')));
  await assert.rejects(publish('01'+'00'.repeat(31),'01'+'00'.repeat(63)));
  await assert.rejects(publish(key,sig.slice(2)));
  const {receiptSha256:hash,publisherSignatureVerified}=await publish(key,sig);
  assert.equal(publisherSignatureVerified,true);
  await assert.rejects(publish(key,sig));
  assert.deepEqual(await pinned(file,receipt,hash,sample),[checkpoint,execution,'publisher']);
  await assert.rejects(pinned(file,receipt,'0'.repeat(64),sample));
  const changed=receipt+'.json';
  writeFileSync(changed,readFileSync(file,'utf8')+' ');
  await assert.rejects(pinned(changed,receipt,hash,sample));
  writeFileSync(receipt,readFileSync(receipt,'utf8').replace('publisher','node'));
  await assert.rejects(pinned(file,receipt,hash,sample));
});

test('own-node freshness at the exact cutoff, immutable historic replay and wrong root',async t=>{
  let when=start+3600;
  t.mock.method(Date,'now',()=>1000*when);
  const receipt=setup(t);
  await assert.rejects(enroll(file,execution,receipt,'node'));
  const {receiptSha256:hash}=await enroll(file,beacon,receipt,'node');
  when++;
  await assert.rejects(enroll(file,beacon,receipt+'2','node'));
  assert.deepEqual(await pinned(file,receipt,hash,sample),[checkpoint,execution,'node']);
  when=start-1;
  await assert.rejects(enroll(file,beacon,receipt+'3','node'));
  await assert.rejects(pinned(file,receipt,hash,sample));
});

test('observations cannot authorize funded recovery, unknown blocks and incomplete snapshots fail',async t=>{
  const receipt=setup(t);
  const {receiptSha256:fingerprint}=await enroll(file,beacon,receipt,'observe');
  const options={file,receipt,fingerprint,block:12332195,archives:[receipt+'.missing']};
  await assert.rejects(restore({...options,lookup:{kind:'funded'},deployment:file}),/Recovery incomplete/);
  await assert.rejects(restore({...options,block:12332196}),/Recovery incomplete/);
  await assert.rejects(restore(options),/No complete archive/);
});

test('two different real Sepolia targets, failover without mixing or falling back to a different block',archive,async t=>{
  const receipt=setup(t);
  const {receiptSha256:fingerprint}=await enroll(file,beacon,receipt,'observe');
  for(const block of [12332195,12333044]){
    const other=block===12332195?12333044:12332195;
    const result=await restore({file,receipt,fingerprint,block,archives:[join(root,String(other)),join(root,String(block))]});
    assert.deepEqual(result.attempts,['INCOMPLETE','PASS_WITHIN_SCOPE']);
    assert.equal(result.kind,'beacon');
    assert.equal(result.executionReplayed,true);
    assert.equal(result.signingEnabled,false);
    assert.equal(result.publicCawDeploymentVerified,false);
    assert.equal(result.count,2);
    t.diagnostic(block+' '+result.transcriptSha256);
  }
});
