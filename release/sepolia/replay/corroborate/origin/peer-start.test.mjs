import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {sample,pins,fresh} from './peer-example.mjs';
import {open,stamp} from './collect.mjs';
import {check,constraint,confirmRoot} from './peer-start.mjs';
import {freshness} from './continuity.mjs';
import {rotate} from '../witness.mjs';
const alt='0x'+'f'.repeat(64);
const live=JSON.parse(readFileSync(join(fresh,'when-checked.json')));
const expected=JSON.parse(readFileSync(join(fresh,'short-result.json')));
const raw=open(join(fresh,'short.json'),pins.signed);
const start=open(join(fresh,'outside.json'),pins.wdstart);
const record=open(join(fresh,'held-proof.json'),pins.wdproof);
const selected=open(join(fresh,'origin.json'),pins.v);
const read=(t)=>{
  const s=sample();
  t.after(s.close);
  return {...s,earlier:open(join(s.old,'when-recent.json'),pins.old,16384),
    peer:open(s.outside[0],pins.wd,2048),path:open(s.outside[3],pins.links,131072)};
};

test('independently supplied start binds both tips, raw states and all history slots offline',async t=>{
  const {outside,base}=read(t);
  const result=await check(['short',...outside,...base]);
  assert.deepEqual(result,expected);
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.equal(result.earlierSlot,11840320);
  assert.equal(result.firstSignedSlot,11841824);
  assert.equal(result.height,12381342);
  assert.equal(result.participants,485);
  assert.equal(result.links,88);
  assert.equal(result.firstLinks,63);
  for(const key of ['localAndPeerReceiptEqual','initialTrustEstablished','independentCustody',
    'remoteCheckpointReplayed','longHistoryRechecked','peerIdentityProved','signingEnabled',
    'publicTransactions','fundedDeployment'])assert.equal(result[key],false,key);
  const {scope,checkedAt,expires,remainingWithMargin,...rest}=live;
  assert.equal(scope,'RECENT_RELATIVE_TO_CALLER_PINS');
  assert.deepEqual({...rest,scope:'HISTORICAL_ONLY'},result);
  assert.equal(remainingWithMargin,expires-checkedAt-15);
  assert.equal(expires,stamp(result.freshStart)+3600);
  assert.ok(remainingWithMargin>0);
});

test('the outside veto rejects late or conflicting records before authority can be inferred',t=>{
  const {peer,path,earlier,outside}=read(t);
  const first={previous:earlier.head,head:{signedSlot:expected.firstSignedSlot},
    network:11155111,point:{slot:expected.freshStart,at:selected.at},uncertaintySeconds:15,
    verifiedByEarlierCommitteePath:true,earlierBeaconAndExecutionProved:true};
  const posted=Number(outside[2]);
  const use=(p=peer,h=path,s=posted,f=first)=>constraint(p,h,earlier,s,f,selected.began);
  assert.equal(use().child,11840321);
  for(const [k,v] of Object.entries({network:1,slot:peer.slot-1,root:alt,finalized:peer.finalized-1,
    signedRoot:alt,height:peer.height+1,hash:alt,checkpoint:'0'.repeat(64),extra:true}))
    assert.throws(()=>use({...peer,[k]:v}),k);
  for(const s of [posted+0.1,selected.began-30,selected.began,stamp(peer.finalized),
    stamp(earlier.head.signatureSlot)+15])
    assert.throws(()=>use(peer,path,s));
  for(const patch of [{previous:{...earlier.head,height:1}},{earlierBeaconAndExecutionProved:false},
    {head:{signedSlot:peer.slot+8192}},{point:{...first.point,slot:peer.finalized}}])
    assert.throws(()=>use(peer,path,posted,{...first,...patch}));
  const broken=structuredClone(path);
  broken.headers[4].parent_root=alt;
  assert.throws(()=>use(peer,broken));
});

test('an older slot, bad ring word, rolled back clock or stale origin cannot qualify',async t=>{
  const {peer}=read(t);
  const {active}=rotate(peer,start,[],raw.at);
  const verified=active.verify(raw.tip,raw.execution,raw.at);
  const run=(data=record,child=peer.slot+1,at=record.at)=>confirmRoot(peer,child,verified,data,raw.at,at);
  await run();
  await assert.rejects(run({...record,extra:true}));
  await assert.rejects(run(record,peer.slot+2));
  await assert.rejects(run(record,peer.slot+1,record.at-1));
  await assert.rejects(run({...record,at:raw.at-1}));
  const bad=structuredClone(record);
  bad.proof.storageProof[0].value='0x1';
  await assert.rejects(run(bad));
  const point={at:selected.at,slot:expected.freshStart};
  assert.equal(freshness(point,raw.at,record.at,live.expires-16,15),1);
  assert.throws(()=>freshness(point,raw.at,record.at,live.expires-14,15));
  assert.throws(()=>rotate(peer,start,[{update:raw.tip,bridge:null}],raw.at));
  const broken=structuredClone(start);
  broken.data.header.beacon.parent_root=alt;
  assert.throws(()=>rotate(peer,broken,[],raw.at));
});

test('the reader never falls back from a requested full run, missing inputs or observer mode',async t=>{
  const {outside,base}=read(t);
  for(const args of [['joined',...outside,...base],['short',...outside,'observers',...base.slice(1)],
    ['short',...outside,...base,'--'],
    ['short',...outside,'renew-observers','-','-','-','-','-','-',...base],['short',...outside.slice(0,-2),'-','--current-inputs',...base],
    ['collect',...outside,...base],['short',outside[0],pins.old,...outside.slice(2),...base]])
    await assert.rejects(check(args));
});

import {compareCycle} from './peer-compare.mjs';
test('historical comparison permits only scope and observation-time differences',()=>{
  const at=JSON.parse(readFileSync(join(fresh,'current-at-review.json')));
  const replay=JSON.parse(readFileSync(join(fresh,'historical.json')));
  assert.equal(compareCycle(at,replay),'HISTORICAL_ONLY');
  const again=JSON.parse(readFileSync(join(fresh,'second-check.json')));
  assert.equal(compareCycle(again,replay),'HISTORICAL_ONLY');
  assert(again.report.checkedAt>at.report.checkedAt&&again.report.remainingWithMargin<at.report.remainingWithMargin);
  for(const change of [r=>r.report.independentCustody=true,
    r=>r.receipt.head.height++,r=>r.report.earlierSlot++,r=>r.report.checkedAt=at.report.checkedAt,
    r=>r.receipt.scope=at.receipt.scope,r=>delete r.receipt.latest.prior]){
    const bad=structuredClone(replay);
    change(bad);
    assert.throws(()=>compareCycle(at,bad));
  }
  for(const change of [r=>r.report.checkedAt++,r=>r.report.remainingWithMargin--,
    r=>r.receipt.secondsRemaining++,r=>r.report.scope='HISTORICAL_ONLY']){
    const bad=structuredClone(at);
    change(bad);
    assert.throws(()=>compareCycle(bad,replay));
  }
});
