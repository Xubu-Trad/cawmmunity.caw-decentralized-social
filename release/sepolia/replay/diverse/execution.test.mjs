import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {external} from './checkpoint.mjs';
import {descendant} from './bridge.mjs';
import {requestRoot} from './request.mjs';
import {execute,accept,sha} from './engines.mjs';
import {materialize} from '../onboard/stateless.mjs';
import {verify} from './verify.mjs';

const fp='87fd8b88f49d184d5fbede51043d21bf87030214f05771f1f7f60ff359737e49';
const signed=JSON.parse(readFileSync(new URL('./bridge/finality.json',import.meta.url)));
const prior={Beacon:'0x6cd45e79bcc5ac774a90712856797ee26e40acc75580a7bfd23742b666d046ef',
  Slot:11793024,SignatureSlot:11793089,Participants:495,execution:signed.execution.hash,
  startingRoot:'0x98d97ff4e9f9c286b2f809e86e25a03a80876a61b3cdaf381f18c30adf429a9d'};
const here=fileURLToPath(new URL('./',import.meta.url));
const live=join(here,'live');
const bridge=join(here,'bridge');
const {CAW_ONBOARD_INPUTS:data,CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,
  CAW_EELS_PYTHON:python,CAW_EELS_SOURCE:source}=process.env;
const inputs={skip:!(data && binary && binarySha256)};
const expected=[
  [12332195,'5a8e4afb5e0f212fbbb69e30b7befb20ee5213848cddb3dad0363061f953e79f',
    'be769af66c096dfa1859bab596724210f983f9356feb2f5e89d00bea62abc5fe'],
  [12333044,'fce11d927f03e9c4471920cf61829a3c784f4431685bf5d10d936bc8b9c9226f',
    '3a05fdefa128863fb32e13426bfaf4fae4e265ed9996086f98bef9506a5df268']
];
const clean=t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-compare-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
};

test('reject the old positive EELS verdicts, wrong chain, status, schema, root, truncation and suffix',()=>{
  for(const [,digest,old] of expected){
    const root='0x'+digest;
    const good=Buffer.from(digest+'01a736aa00000000000115','hex');
    assert.equal(accept(good,root),good.toString('hex'));
    assert.throws(()=>accept(Buffer.from(old+'01a736aa00000000000115','hex'),root));
    for(const offset of [0,31,32,33,40,41,42]){
      const bad=Buffer.from(good);
      bad[offset]^=1;
      assert.throws(()=>accept(bad,root));
    }
    assert.throws(()=>accept(good.subarray(0,42),root));
    assert.throws(()=>accept(Buffer.concat([good,Buffer.alloc(1)]),root));
  }
});

test('signed descendant from both verification paths includes the exact selected checkpoint',async t=>{
  const record=await external(live,fp);
  const result=await descendant(record,prior,bridge);
  assert.equal(result.participants,495);
  assert.equal(result.confirmedAncestor,record.beacon);
  await assert.rejects(descendant(record,{...prior,Beacon:record.beacon},bridge));
  const dir=clean(t);
  const write=(key,obj)=>writeFileSync(join(dir,key+'.json'),JSON.stringify(obj));
  const proof=JSON.parse(readFileSync(join(bridge,'finality.json')));
  const link=JSON.parse(readFileSync(join(bridge,'link.json')));
  write('link',link);
  const bad=structuredClone(proof);
  bad.update.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96);
  write('finality',bad);
  await assert.rejects(descendant(record,prior,dir));
  write('finality',proof);
  link.proofs[0].storageProof[0].proof.pop();
  write('link',link);
  await assert.rejects(descendant(record,prior,dir));
});

test('no empty, duplicate or multi-block funded request',async()=>{
  for(const targets of [[],[{block:1},{block:1}]])
    await assert.rejects(verify({targets}),/Incomplete execution comparison/);
  await assert.rejects(verify({targets:[{block:1},{block:2}],account:{}}),/Incomplete execution comparison/);
});

function emptyWitness(bytes){
  const start=2+bytes.readUInt32LE(6);
  const raw=Buffer.concat([bytes.subarray(0,start),Buffer.alloc(12)]);
  for(let i=0;i<12;i+=4)raw.writeUInt32LE(12,start+i);
  return raw;
}

test('valid request root but no witness fails both Ethrex and Geth',inputs,async t=>{
  const dir=clean(t);
  const {file,receipt,fingerprint}=await external(live,fp);
  for(const [n,digest] of expected){
    const path=join(data,'stateless',String(n));
    const raw=readFileSync(path+'.ssz');
    const output=execute(raw,{binary,binarySha256});
    assert.equal(output.requestRoot,'0x'+digest);
    assert.throws(()=>execute(raw,{binary,binarySha256:'0'.repeat(64)}));
    const bad=emptyWitness(raw),input=join(dir,n+'.ssz');
    assert.equal(requestRoot(bad),output.requestRoot);
    writeFileSync(input,bad);
    assert.throws(()=>execute(bad,{binary,binarySha256}));
    const rejection=execFileSync(binary,[],{input:bad,timeout:90000});
    assert.equal(rejection.toString('hex'),digest+'00a736aa00000000000115');
    await assert.rejects(materialize(file,receipt,fingerprint,path+'.json',input,sha(bad),join(dir,String(n))));
  }
});

test('EELS rejects the same missing witness with the correct SSZ request root',
  {skip:!(python && source && data)},()=>{
    for(const [n,digest] of expected){
      const input=emptyWitness(readFileSync(join(data,'stateless',n+'.ssz')));
      const invalid=execFileSync(python,['-B','-P',join(here,'eels/run.py')],{
        env:{PYTHONPATH:source,PYTHONNOUSERSITE:'1',LANG:'C'},input,timeout:120000});
      assert.equal(invalid.toString('hex'),digest+'00a736aa00000000000115');
    }
  });
