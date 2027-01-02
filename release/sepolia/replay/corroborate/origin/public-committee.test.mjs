import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readPoint} from './outside-return.mjs';
import {select,checkTime,verifyBoth,binding} from './public-committee.mjs';
import {gather} from './collect-committee.mjs';

// Offline regression fixtures only. Old repository files provide the same
// public values as the services. Artificial timing here is never evidence.
const get=name=>JSON.parse(readPoint(new URL(name+'.json',import.meta.url)));
const old=get('holder-check/short-path');
const prior=get('reopened/fourteen/checkpoint/witness');
const stage=get('rotation-five/seventeen/checkpoint/witness');
const a=get('public-committee/peer-later');
const stop=get('public-committee/target');
const newer=get('outside-return/second');
const fixed=get('outside-return/pre-rotation');
const steps=[...prior.steps,stage.steps[0]].map(({update})=>update);
const mark=['15',
  '11840320',
  '0x199adaecfb34c93cdb2dd1be2f07166cdc7e1395be0b7df13a13212ea57a4ca1',
  '11840384',
  '0x64272bad7a53d0f4c8389cd60d1b95e52341de9f1fe4ca8b888b4f648bff5305',
  '0x6c132d9c5f347e911df11205c9f128a7b7db2f872ec0f878d4ee5e27fe82e7b7',
  '1797824934'];
const target='0x684809ea414c5c50f04693b4fa24e8e4b32838a7e5f63bf3a7bc855f7aef3b0f';
const tick=slot=>1655733600+slot*12;
const options=[...mark,'11884544',target,String(tick(11884544)+780)];
const record={schema:'caw/sepolia/public-committees/1',route:'publicnode',method:'finality',
  began:newer.began,observed:newer.observed,end:newer.end,first:old.bootstrap,
  second:a,earlier:prior.steps[0].bridge.bootstrap,steps,tip:stop,update:newer.update,execution:newer.execution};
const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const right=base=>({...base,route:'lodestar'});
const compare=(one=record,two=right(record),args=options,mode='historical')=>{
  const wrap=r=>encode({selection:binding(select(args),r.method),...r});
  return verifyBoth(mode,args,wrap(one),wrap(two));
};
const mutate=(f,base=record)=>{const data=structuredClone(base);f(data);return data};
const changed=x=>x.slice(0,-1)+(x.endsWith('0')?'1':'0');
const changedArg=(i,v)=>options.with(i,v);
const hex=x=>'0x'+createHash('sha256').update(x).digest('hex');

test('both retained roots commit to the successor and both paths independently reach the target',()=>{
  const r=compare();
  assert.equal(r.scope,'HISTORICAL_ONLY');
  assert.equal(r.checkedAt,null);
  assert.deepEqual(r.agreedRotations.map(x=>x.from),[1445,1446,1447,1448,1449]);
  assert.equal(r.end.height,12421117);
  assert.equal(r.end.hash,newer.execution.hash);
  assert.equal(r.end.root,target);
  assert.equal(r.olderAgeAtPublication,7494);
  assert.equal(r.corroboratedNext,null);
  assert.deepEqual([r.initialTrustEstablished,r.independentCustody,r.releaseEnabled,r.sourceIndependenceEstablished,
    r.provesContinuousBlockHistory,r.timestampAuthenticated,r.offlineProofOfTLS],Array(7).fill(false));
});
test('the same signed public data cannot become current with stale caller times',()=>{
  assert.throws(()=>compare(record,right(record),options,'current'),/expired current/);
  assert.throws(()=>compare(record,right(record),options,'recent'),/explicit mode/);
});
test('an exact whole-period update separately proves the next roster under the end state',()=>{
  const t=tick(11878400);
  const proof={...record,method:'period',tip:fixed.start,execution:fixed.execution,update:fixed.step,
    began:t+900,observed:t+901,end:t+902};
  const args=[...mark,'11878400','0xa19bbdd9a2918b8143dc2271ddff91a79bd304cc06588bf98385c01160a51cb7',String(t+860)];
  const r=compare(proof,right(proof),args);
  assert.match(r.corroboratedNext,/^0x[0-9a-f]{64}$/);
  assert.equal(r.end.height,12415308);
  assert.throws(()=>compare(mutate(x=>x.update.data.next_sync_committee.pubkeys.reverse(),proof),right(proof),args),
    /committee branch/);
  assert.throws(()=>compare({...proof,method:'finality'},right(proof),args),/unexpected light/);
});
test('late, swapped, malformed, overlapping or overlong outside observations fail before collection',()=>{
  for(const [i,v] of [[0,'0'],[0,'61'],[0,15],[1,'011840320'],[1,'11840321'],[2,mark[4]],
    [3,'11845632'],[5,'0x'+'0'.repeat(64)],[6,'1797817040'],[6,options.at(-1)],
    [7,'11840448'],[7,'11919360'],[9,String(tick(11884544)+1785)]]){
    assert.throws(()=>select(changedArg(i,v)),undefined,'index '+i);
  }
  assert.throws(()=>select([...options,'x']));
});
test('time separation is strict and expiry is exclusive even in historical mode',()=>{
  const c=select(options),n=c.seen;
  checkTime(c,n+31,n+31,c.until-1,c.until);
  assert.throws(()=>checkTime(c,n+30,n+31,c.until-1,c.until),/overlap/);
  assert.throws(()=>checkTime(c,n+31,n+31,c.until,c.until),/expired/);
  assert.throws(()=>checkTime(c,n+31,n+32,n+31,c.until),/order/);
  assert.throws(()=>checkTime(c,n+31,n+31,n+32,n+31),/order/);
});
test('one wrong held root, slot, or execution hash excludes both returns',()=>{
  for(const [i,v] of [[1,'11840352'],[2,changed(mark[2])],[3,'11840416'],[4,changed(mark[4])],[5,changed(mark[5])]]){
    assert.throws(()=>compare(record,right(record),changedArg(i,v)),/trusted root|retained slot|execution hash/);
  }
});
test('the next committee and its aggregate must be committed in the old, later retained state',()=>{
  for(const f of [x=>x.pubkeys.reverse(),x=>x.aggregate_pubkey=changed(x.aggregate_pubkey)]){
    assert.throws(()=>compare(mutate(x=>f(x.steps[0].data.next_sync_committee))),/successor not committed/);
  }
  assert.throws(()=>compare(mutate(x=>x.first.data.current_sync_committee_branch[1]=hex('other'))),/committee branch/);
  assert.throws(()=>compare(mutate(x=>x.second.data.header.execution_block_hash=hex('other'))),/execution branch/);
});
test('an offered earlier committee cannot become its own authority',()=>{
  assert.throws(()=>compare({...record,earlier:old.bootstrap}),/trusted root/);
  assert.throws(()=>compare(mutate(x=>x.earlier.data.current_sync_committee.pubkeys.reverse())),/committee branch/);
  assert.throws(()=>compare(mutate(x=>x.steps[0].data.signature_slot='11840320')),/wrong earlier transition/);
});
test('one missing, extra, reordered, incomplete or repeated transition fails',()=>{
  for(const steps of [record.steps.slice(1),[...record.steps,fixed.step]])assert.throws(()=>compare({...record,steps}),/missing or extra/);
  assert.throws(()=>compare(mutate(x=>x.steps.splice(1,2,x.steps[2],x.steps[1]))),/committee period/);
  assert.throws(()=>compare(mutate(x=>x.steps[1]=x.steps[0])),/committee period/);
  assert.throws(()=>compare(mutate(x=>delete x.steps[0].data.next_sync_committee)),/unexpected light/);
});
test('an altered aggregate, attested checkpoint, or finality path is refused',()=>{
  assert.throws(()=>compare(mutate(x=>x.steps[0].data.sync_aggregate.sync_committee_bits='0x'+'0'.repeat(128))),/participation/);
  assert.throws(()=>compare(mutate(x=>x.steps[1].data.attested_header.beacon.parent_root=hex('other'))),/signature/);
  assert.throws(()=>compare(mutate(x=>x.update.data.finality_branch[0]=hex('other'))),/finality branch/);
});
test('a different end root, altered block, reopened committee or late signing slot fails',()=>{
  assert.throws(()=>compare(record,right(record),changedArg(8,changed(target))),/end differs/);
  assert.throws(()=>compare(mutate(x=>x.execution.stateRoot=hex('other'))),/header rejected/);
  assert.throws(()=>compare(mutate(x=>x.tip.data.current_sync_committee.pubkeys.reverse())),/committee branch/);
  assert.throws(()=>compare(mutate(x=>x.update.data.signature_slot='11884612')),/time window/);
});
test('the second path is mandatory and receives all checks',()=>{
  assert.throws(()=>compare(record,record),/source record/);
  assert.throws(()=>compare(record,mutate(x=>x.execution.stateRoot=hex('other'),right(record))),/header rejected/);
  assert.throws(()=>compare({...record,known:'from archive'}),/source record/);
  assert.throws(()=>verifyBoth('historical',options,Buffer.from('{"a":1,"a":2}'),encode(right(record))),/JSON/);
});
test('collector rejects unknown origins and stale controls before network access',async()=>{
  let n=0;
  const read=()=>{n++;throw Error('unexpected network')};
  await assert.rejects(gather('other',select(options),'finality',read),/fixed route/);
  await assert.rejects(gather('publicnode',select(options),'finality',read),/expired/);
  assert.equal(n,0);
});

test('changing the declared uncertainty, method or receipt time requires a new observation',()=>{
  const selection=binding(select(options),'finality');
  const saved={...record,selection};
  for(const args of [changedArg(0,'14'),changedArg(6,'1797824935'),changedArg(9,String(Number(options.at(-1))-1))]){
    assert.throws(()=>compare(saved,right(saved),args),/timing policy/);
  }
  assert.throws(()=>compare({...saved,method:'period'},right(saved)),/timing policy/);
});

test('read-only acquisition uses only the declared chain data and never switches to an alternative',async t=>{
  // Set the test runner's clock for the transport stub only, never the OS.
  t.mock.timers.enable({apis:['Date'],now:record.observed*1000});
  const requests=[];
  const prefix='https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/light_client/';
  const c=select(options);
  const replies=new Map([
    [prefix+'finality_update',record.update],
    [prefix+'updates?start_period=1445&count=5',steps],
    [prefix+'bootstrap/'+c.firstRoot,record.first],
    [prefix+'bootstrap/'+c.secondRoot,record.second],
    [prefix+'bootstrap/'+c.targetRoot,record.tip],
    [prefix+'bootstrap/'+prior.steps[0].bridge.root,record.earlier]
  ]);
  const get=async (url,opts)=>{
    requests.push(url);
    if(opts){
      assert.equal(url,'https://ethereum-sepolia-rpc.publicnode.com');
      assert.deepEqual(opts.body,{id:1,jsonrpc:'2.0',method:'eth_getBlockByHash',params:[newer.execution.hash,false]});
      return {jsonrpc:'2.0',id:1,result:{...record.execution,transactions:['unused']}};
    }
    assert(replies.has(url));
    return replies.get(url);
  };
  const page=JSON.parse(await gather('publicnode',c,'finality',get));
  assert.deepEqual(page.execution,record.execution);
  assert.deepEqual(page.steps,steps);
  assert.equal(page.selection,binding(c,'finality'));
  assert.equal(requests.length,7);
  const seen=requests.length;
  const late=mutate(x=>x.update.data.signature_slot='11884612').update;
  replies.set(prefix+'finality_update',late);
  await assert.rejects(gather('publicnode',c,'finality',get),/uncertain signature/);
  assert.equal(requests.length,seen+1);
  replies.set(prefix+'finality_update',fixed.step);
  await assert.rejects(gather('publicnode',c,'finality',get),/target moved/);
  assert.equal(requests.length,seen+2);
  replies.set(prefix+'updates?start_period=1450&count=1',[]);
  await assert.rejects(gather('publicnode',c,'period',get),/missing full update/);
  assert.equal(requests.length,seen+3);
});
