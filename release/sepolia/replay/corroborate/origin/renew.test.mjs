import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {open,stamp,recover} from './collect.mjs';
import {verifyOrigin} from './follow.mjs';
import {compare} from './bind.mjs';
import {retained,link,renew} from './renew.mjs';
import {match} from './header.mjs';

const file=s=>fileURLToPath(new URL(s,import.meta.url));
const read=(name,pin)=>open(file(name),pin);
const oldPin='27f09dd997fa324855296c5d36897d5344211c24abfa12228ed4090266dd5721';
const old=read('reference/when-recent.json',oldPin);
const next=read('renewal/when-recent.json','4a558b6338594be026c3e6a57457d6c697f50f9980a7bbca473a7167bc6f6df3');
const clone=(x,fn)=>{const y=structuredClone(x);fn(y);return y};
const cold=x=>clone(x,v=>{delete v.checkedAt;delete v.secondsRemaining;v.scope='HISTORICAL_ONLY'});
const header=read('renewal/header.json',next.header);
const origin=read('renewal/origin.json',next.observation);
const later=read('renewal/later.json',next.beaconProof);
const start=read('renewal/short.json','e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b');
const config=read('origins.json',old.originPolicy);
const peer=read('header-source.json',old.headerPolicy);

test('a pinned receipt is only a comparison after reconstructing the previous history',async()=>{
  retained(old,cold(old),next.checkedAt);
  assert.throws(()=>retained(old,cold(old),old.checkedAt-1),/prior clock/);
  for(const f of [x=>x.scope='HISTORICAL_ONLY',x=>x.checkedAt++,x=>x.head.height++,
    x=>x.latest.checkpoint=next.latest.checkpoint,x=>x.extra=true,x=>x.callerRootAlsoMatched=true,
    x=>x.signingEnabled=true,x=>x.network=1,x=>x.secondsRemaining++])
    assert.throws(()=>retained(clone(old,f),cold(old),next.checkedAt));
  await assert.rejects(renew(['current',file('reference/when-recent.json'),'a'.repeat(64)]),/outside fingerprint/);
});

test('renewal after the previous time limit uses a different root and separate provider observations',async()=>{
  assert(next.point.at>old.point.expires);
  assert.equal(next.point.slot,11839616);
  const point=await recover(origin,config,next.checkedAt);
  assert.deepEqual(point,next.point);
  assert.deepEqual(match(point,config,peer,header,next.checkedAt),later.start.data.header.beacon);
  const direct=await verifyOrigin(point,start,next.checkedAt);
  assert.equal(direct.height,point.height);
  assert(!direct.originProvedUnderLaterHead);
  const head=await verifyOrigin(point,later,next.checkedAt);
  assert.deepEqual(head,next.head);
  assert(head.originProvedUnderLaterHead&&head.height===12379371);
  // A legitimate earlier finality update still cannot stand in for the exact head.
  const chain={schema:'caw/sepolia/continued/1',network:11155111,scope:'HISTORICAL_ONLY',
    additional:[next.latest],latest:{slot:head.signedSlot,height:head.height,header:head.head,readersAgree:true}};
  compare(head,chain,true);
  assert.throws(()=>compare(direct,chain,true),/different signed histories/);
  await assert.rejects(verifyOrigin(point,{...later,proof:null},next.checkedAt),/ancestor/);
});

test('a replay after expiry stays historical and cannot extend the one-hour limit',()=>{
  const end=stamp(next.point.slot)+3600;
  link(old,next,'current',next.checkedAt);
  link(old,next,'current',end);
  assert.throws(()=>link(old,next,'current',end+1),/one-hour/);
  assert.throws(()=>link(old,next,'current',next.checkedAt-1),/receipt clock/);
  link(old,cold(next),'historical',end+1);
  assert.throws(()=>link(old,cold(next),'current',end+1),/scope/);
  assert.throws(()=>link(old,next,'historical',end+1),/scope/);
  assert.throws(()=>link(old,old,'current',next.checkedAt),/successor/);
});

test('renewal resists an archive moving its own starting line',()=>{
  for(const f of [x=>x.checkpoints--,x=>x.latest.index++,x=>x.latest.prior=old.latest.prior,
    x=>x.latest.priorSignedSlot--,x=>x.latest.signedSlot=old.latest.signedSlot,
    x=>x.latest.proof=old.latest.proof,x=>x.point.at=old.checkedAt,x=>x.point.slot=old.head.signedSlot,
    x=>x.point.root=old.point.root,x=>x.point.hash=old.point.hash,x=>x.point.height=old.head.height,
    x=>x.headerPolicy=old.header,x=>x.originPolicy=old.observation,x=>x.header=old.header,
    x=>x.latest.rotations++,x=>x.latest.gethPeriods++,x=>x.network=1])
    assert.throws(()=>link(old,clone(next,f),'current',next.checkedAt));
  const local=clone(old,x=>x.callerRootAlsoMatched=true);
  assert.throws(()=>link(local,next,'current',next.checkedAt),/downgrade/);
  link(local,clone(next,x=>x.callerRootAlsoMatched=true),'current',next.checkedAt);
});
