import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {encode,hash,open} from './collect.mjs';
import {tree} from '../../beacon/header.mjs';
import {api,example} from './interval-example.mjs';
import {carried,checkStart,chronological,earlierPath,fetchEarlier,heldRecord,
  prepare,reservation} from './interval.mjs';
import {check,predecessor,tie} from './guarded.mjs';

const here=f=>fileURLToPath(new URL('corroboration/'+f+'.json',import.meta.url));
const long=open(here('joined'),'1b9fb247e2ba3cadec52df69ecb53916f842ff10278404d9e02253d25df3de28');
const timed=open(here('observed-time'),'80322a5b6a20bb2618a90d9288bfd45723590089d4df44271e696a5a88a3a1c5');
function set(t){
  const dir=mkdtempDisposableSync(join(tmpdir(),'epoch-agreement-'));
  t.after(()=>dir.remove());
  return {...example(dir.path),dir:dir.path};
}
const bad='9'.repeat(64);
const clone=structuredClone;

test('a two-epoch agreement across simulated operators reaches the real signed Sepolia head',async t=>{
  const f=set(t),s=await checkStart(f.args);
  assert.equal(s.scope,'HISTORICAL_ONLY');
  assert.deepEqual(s.head,f.real.head);
  assert.equal(s.earlierLinks,58);
  assert.equal(s.earlierSkipped,6);
  assert.equal(s.rotations,0);
  assert.equal(s.forward.parentLinks,59);
  assert.equal(s.head.height,12379974);
  assert.equal(s.head.participants,485);
  predecessor(s.held,f.prior,s.held.prior,null,'-');
  const end=tie(s,long,s.held.prior,timed.checkedAt);
  assert.equal(end.height,12380003);
  assert.equal(end.signedSlot,11840384);
  assert.equal(end.signedLinks,88);
  assert.equal(end.nextReceipt,undefined);
  for(const field of ['initialTrustEstablished','independentCustody','observerIdentitiesProved',
    'publicTransactions','signingEnabled','fundedDeployment'])assert.equal(end[field],false);
  await assert.rejects(checkStart(['current',...f.args.slice(1)]),/one-hour/);
  await assert.rejects(check(['-','-',...f.args,'--history','sample','current']));
});

test('precommit is exclusive and a future, late or same-source observation cannot be substituted',t=>{
  const f=set(t),{values,locked}=f;
  t.mock.method(Date,'now',()=>f.record.at*1000);
  const dest=join(f.dir,'record2.json');
  const created=prepare([dest,...locked.slice(2)]);
  assert.equal(created.pin,locked[1]);assert.equal(created.initialTrustEstablished,false);
  assert.throws(()=>prepare([dest,...locked.slice(2)]),/EEXIST/);
  for(const edit of [
    v=>v[0].laterCustody=v[0].earlierCustody,v=>v[0].uncertaintySeconds=0,
    v=>v[1]=v[4],v=>v[2]=v[6],v=>v[5]=v[3],v=>v[6]=v[4],
    v=>v[7]=v[5].at+30,v=>v[7]=v[5].at+91,v=>v[7]=v[5].at-1,
    v=>v[3].before.data.el_offline=true,v=>v[5].after.data.is_optimistic=true,
    v=>v[3].first.data.canonical=false,v=>v[5].selected.data.root='0x'+bad,
    v=>v[5].chain.data.genesis_fork_version='0x00000000',
    v=>v[5].selected=api({...v[5].selected.data.header.message,body_root:'0x'+bad})]){
    const x=clone(values);edit(x);assert.throws(()=>reservation(...x));
  }
  for(const i of [1,3,4,6,8]){
    const x=locked.slice();x[i]=bad;assert.throws(()=>heldRecord(x));
  }
});

test('rebuild the older parent chain and check all omissions and substitutions',async t=>{
  const {record,a,earlier}=set(t);
  const {headers}=earlier.parents;
  const known=new Map(headers.map(h=>[tree(h),api(h)]));
  let gets=0;
  const again=await fetchEarlier(record,a,async key=>{gets++;return known.get(key)},async point=>{
    assert.deepEqual(point,record.first);
    return earlier.start;
  });
  assert.deepEqual(again,earlier);
  assert.equal(gets,57);
  await assert.rejects(fetchEarlier(record,a,async()=>a.first,async()=>earlier.start));
  for(let n=0;n<headers.length;n++){
    const wrong=headers.slice();
    wrong[n]={...headers[n],state_root:'0x'+bad};
    for(const h of [headers.filter((_,i)=>i!==n),wrong])
      assert.throws(()=>earlierPath(record,{...earlier.parents,headers:h}));
  }
});

test('valid later data cannot repair a bad earlier committee or skip a mandatory transition',t=>{
  const {record,earlier,initial,real}=set(t);
  const verify=(x=earlier,y=initial,h=real.head,r=[])=>carried(record,x,y,h,r);
  const other=clone(earlier);
  other.start.data.current_sync_committee_branch[0]='0x'+bad;
  assert.throws(()=>verify(other));
  const first=clone(initial);first.tip.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96);
  assert.throws(()=>verify(earlier,first));
  assert.throws(()=>verify(earlier,initial,{...real.head,participants:13}));
  assert.throws(()=>verify(earlier,initial,real.head,[{}]),/committee advance/);
  assert.throws(()=>verify(earlier,initial,{...real.head,signatureSlot:real.head.signatureSlot+8192}),
    /committee advance/);
});

test('exact expiry, retrospective reservations, substituted histories and a slow replay block current use',async t=>{
  const f=set(t),{record,source,initial,real}=f;
  const boundary=record.expires-record.uncertaintySeconds;
  chronological(record,source,initial,boundary-1,false);
  assert.throws(()=>chronological(record,source,initial,boundary,false));
  assert.throws(()=>chronological(record,{...source,began:record.at+30},initial,boundary-1,false));
  assert.throws(()=>chronological(record,{...source,began:record.lastAt+121},initial,boundary-1,false));
  // The files have expired. The simulated clock exercises arithmetic only.
  t.mock.method(Date,'now',()=>real.checkedAt*1000);
  const start=await checkStart(['current',...f.args.slice(1)]);
  const result=tie(start,timed,record.prior,timed.checkedAt);
  assert.equal(result.remainingWithMargin,359);
  assert.equal(result.nextReceipt,hash(encode(timed.renewal.accepted)));
  assert.throws(()=>tie(start,timed,record.prior,boundary));
  assert.throws(()=>tie(start,timed,record.prior,real.checkedAt-1));
  for(const edit of [v=>v.initial.head.signedRoot='0x'+bad,v=>v.initial.inputs.anchor=null,
    v=>v.initial.inputs.parents=bad,v=>v.initial.inputs.observation=bad,
    v=>v.initial.point.root='0x'+bad,v=>v.renewal.accepted.latest.gethPeriods--,
    v=>v.renewal.accepted.head.signedSlot--,v=>v.renewal.previousReceipt=bad]){
    const x=clone(timed);edit(x);assert.throws(()=>tie(start,x,record.prior,timed.checkedAt));
  }
});

test('a separately retained decision can veto a reset and cannot replace the underlying receipt',t=>{
  const {record:r,prior:p}=set(t),a=p.head;
  const old={schema:'caw/sepolia/held-continuation/1',network:11155111,
    scope:'CURRENT_RELATIVE_TO_OUTSIDE_PINS',operatorPolicy:r.policy,
    nextReceipt:r.prior,checkpoint:p.latest.checkpoint,index:p.checkpoints,
    signedSlot:a.signedSlot,signedRoot:a.signedRoot,height:a.height,execution:a.head,
    expires:p.point.expires,checkedAt:p.checkedAt};
  const pin=hash(encode(old)),held={...r,prior:pin};
  predecessor(held,p,r.prior,old,pin);
  assert.throws(()=>predecessor(held,p,r.prior,null,'-'));
  assert.throws(()=>predecessor(held,p,r.prior,old,bad));
  for(const [field,x] of Object.entries({scope:'HISTORICAL_ONLY',operatorPolicy:bad,nextReceipt:bad,
    checkpoint:bad,index:9,height:a.height+1,execution:'0x'+bad,signedRoot:'0x'+bad,
    checkedAt:r.firstBegan+1,expires:old.expires+100})){
    const fake={...old,[field]:x};
    const fp=hash(encode(fake));
    assert.throws(()=>predecessor({...held,prior:fp},p,r.prior,fake,fp));
  }
});
