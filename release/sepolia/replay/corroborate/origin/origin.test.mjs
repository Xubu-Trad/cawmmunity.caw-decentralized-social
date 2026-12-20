import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {open,recover,policy,timely,stamp} from './collect.mjs';
import {distinct,match} from './header.mjs';
import {verifyOrigin} from './follow.mjs';
import {compare,outside} from './bind.mjs';
import {rotate} from '../witness.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const load=(file,pin)=>open(path(file),pin);
const peers=load('origins.json','eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648');
const peer=load('header-source.json','bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053');
const direct=load('reference/header1.json','ec30056b47a48ac548e579fedf72ba4ee0426255b3ebeb9a55bfae3e3f2d688a');
const record=load('reference/origin1.json','6fd1506421d2cb33f2b20a34e624048dd5704d0923cc345bfaee989f81a52cec');
const first=load('reference/proof1.json','2addf7fc45090648abb8933308b2eacc5984bd90f083539f1fd958340f3cda52');
const next=load('reference/proof2.json','120b56b9d1cc2a13326f09054cefc3bb6143a887990dbe6a31f321bf2c1f254f');
const eighth=load('../reference-continued/step/checkpoint/witness.json','4374b3114a27f007e3fc89636a02b89991935192f4a6c621fd437478b39f4356');
const point=await recover(record,peers,direct.at);
const other='0x'+'42'.repeat(32);
const mutate=(x,f)=>{const v=structuredClone(x); f(v); return v};

test('two finalized RPC headers + timestamp and parent root under the same state',async()=>{
  assert.equal(point.slot,11839200);
  assert.equal(point.height,12378943);
  assert.equal(point.root,'0x06d7f72e0be4b7b56b4a44e1f3969acfc7317fb57e51643751617aacc411975c');
  assert.deepEqual(match(point,peers,peer,direct,direct.at),first.start.data.header.beacon);
  assert(outside(point,String(point.slot),point.root));
  assert.equal(outside(point,'-','-'),false);
  assert.throws(()=>outside(point,'11839200',other));
  assert.throws(()=>outside(point,'11839232',point.root));
  assert.throws(()=>outside(point,'-',point.root));
  assert.throws(()=>load('reference/origin1.json','0'.repeat(64)));
  assert.throws(()=>load('reference/origin1.json','a'.repeat(64)));
});
test('one host, one key, unpinned policy, different network and path are refused',async()=>{
  for(const patch of [
    x=>x.peers[1].origin=x.peers[0].origin,x=>x.peers[1].spki=x.peers[0].spki,
    x=>x.network=1,x=>x.peers.length=1,x=>x.peers[0].origin='http://example.com',
    x=>x.peers[0].origin='https://example.com/path'
  ])assert.throws(()=>policy(mutate(peers,patch)));
  for(const field of ['origin','spki'])
    assert.throws(()=>distinct(peers,{...peer,[field]:peers.peers[0][field]}));
  await assert.rejects(recover(record,{...peers,proof:0},direct.at));
});
test('conflict of valid execution blocks, invalid path, changed slot, stale time',async()=>{
  for(const patch of [
    x=>x.headers[1]=next.execution,x=>x.headers[0].stateRoot=other,
    x=>x.proof.storageProof.reverse()&&x.proof.storageProof.pop(),
    x=>x.proof.storageProof[0].value='0x2',x=>x.proof.storageProof[1].value=other,
    x=>x.began=x.at+1,x=>x.began=x.at-91,x=>x.network=1
  ])await assert.rejects(recover(mutate(record,patch),peers,direct.at));
  timely(point.slot,point.at,point.expires);
  assert.equal(point.expires,stamp(point.slot)+3600);
  await assert.rejects(recover(record,peers,point.expires+1),/one-hour/);
  await assert.rejects(recover(record,peers,point.at-1,true));
  assert.deepEqual(await recover(record,peers,point.expires+1,true),point);
});
test('unfinalized, noncanonical, execution optimistic or conflicting third origin',()=>{
  for(const patch of [
    x=>x.body.finalized=false,x=>x.body.execution_optimistic=true,x=>x.body.data.canonical=false,
    x=>x.body.data.root=other,x=>x.body.data.header.message.slot='11839232',x=>x.began=x.at-31
  ])assert.throws(()=>match(point,peers,peer,mutate(direct,patch),direct.at));
  assert.throws(()=>match(point,peers,peer,direct,point.expires+1));
});
test('bootstrap -> exact finality and a later head with ancestor proof',async()=>{
  const a=await verifyOrigin(point,first,direct.at);
  const b=await verifyOrigin(point,next,direct.at);
  assert.equal(a.height,point.height);
  assert(!a.originProvedUnderLaterHead);
  assert.equal(b.height,12378975);
  assert.equal(b.signedSlot,11839296);
  assert.equal(b.participants,485);
  assert(b.originProvedUnderLaterHead);
  await assert.rejects(verifyOrigin(point,next,point.expires+1));
  assert.deepEqual(await verifyOrigin(point,next,point.expires+1,true),b);
  const checkpoint={slot:b.signedSlot,root:b.signedRoot,...b,gethPeriods:343};
  const result={schema:'caw/sepolia/continued/1',network:11155111,scope:'HISTORICAL_ONLY',
    additional:[checkpoint],latest:{slot:b.signedSlot,height:b.height,header:b.head,readersAgree:true}};
  compare(b,result,true);
  assert.throws(()=>compare(a,result,true));
  assert.throws(()=>compare(b,result,false));
  for(const patch of [
    x=>x.latest.header=other,x=>x.additional[0].gethPeriods--,x=>x.additional[0].signatureSlot++,
    x=>x.additional[0].signedRoot=other,x=>x.latest.readersAgree=false,x=>x.additional[0].root=other
  ])assert.throws(()=>compare(b,mutate(result,patch),true));
});
test('reject replacement keys, wrong ancestry, changed signature, future capture and dropped proof',async()=>{
  await assert.rejects(verifyOrigin({...point,hash:other},first,direct.at));
  await assert.rejects(verifyOrigin({...point,hash:other},next,direct.at));
  for(const patch of [
    x=>x.start.data.header.beacon.state_root=other,
    x=>x.start.data.current_sync_committee.pubkeys.reverse(),
    x=>x.tip.data.sync_aggregate.sync_committee_signature='0x'+'01'.repeat(96),
    x=>x.proof=null,x=>x.proof.storageProof[0].value=other,x=>x.at=direct.at+1,
    x=>x.execution.hash=other,x=>x.tip.data.signature_slot='11849000'
  ])await assert.rejects(verifyOrigin(point,mutate(next,patch),direct.at));
});
test('real transition over period 1444 -> 1445 must be consecutive, proved and signed',()=>{
  const baseline=JSON.parse(readFileSync(path('../reference-continued/step/choice.json')));
  const {active,rotations}=rotate(baseline,eighth.start,eighth.steps,eighth.time);
  assert.deepEqual(rotations.map(x=>[x.from,x.to]),[[1444,1445]]);
  assert.equal(active.verify(eighth.tip,eighth.execution,eighth.time).finalizedSlot,11838432);
  assert.throws(()=>rotate(baseline,eighth.start,[],eighth.time).active.verify(eighth.tip,eighth.execution,eighth.time));
  assert.throws(()=>rotate(baseline,eighth.start,[...eighth.steps,...eighth.steps],eighth.time));
  assert.throws(()=>rotate(baseline,eighth.start,mutate(eighth.steps,x=>x[0].update.data.next_sync_committee.pubkeys.reverse()),eighth.time));
});
test('incomplete invocation outputs no root or partial evidence',()=>{
  for(const name of ['collect','header','follow','bind']){
    const result=spawnSync(process.execPath,[path(name+'.mjs'),'current'],{encoding:'utf8'});
    assert.equal(result.status,2);assert.equal(result.stdout,'');assert.match(result.stderr,/^INCOMPLETE/);
  }
});
