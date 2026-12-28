import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stamp,hash,encode} from './collect.mjs';
import {withExample} from './entry-crossing.example.mjs';
import {fingerprint,receipt,plan,expectedEnd,equalPoint,audit} from './entry-crossing.mjs';

const get=(name)=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const reference=get('entry-crossing/retained.json');
const pin=i=>hash(encode(i));

test('reopen both station records, retained stops, two same-period heads and full committee packets',async()=>{
  await withExample(async({args})=>{
    const result=await audit(args);
    assert.deepEqual(result,reference);
    assert.equal(result.priorSlot,11880512);
    assert.equal(result.pairedThrough,11880544);
    assert.equal(result.sameUpdateAtCommonStop,true);
    assert.equal(result.receiptBeforeArchive,30);
    assert.equal(result.observedTransitions,6);
    assert.equal(result.path[0].height,12423025);
    assert.equal(result.scope,'HISTORICAL_ONLY');
    assert.equal(result.additionalIndependentConfirmations,0);
    for(const flag of ['sourceIndependenceEstablished','initialTrustEstablished','timestampAuthenticated',
      'independentCustody','provesContinuousBlockHistory','signingEnabled','publicTransactions',
      'releaseEnabled','freshVetoChecked'])assert.equal(result[flag],false);
  });
});

test('outside marks bind order, clock margin and all five different inputs',()=>{
  const values=[1,2,3,4,5].map(pin);
  const mark=fingerprint(15,values);
  assert.notEqual(mark,fingerprint(15,values.toReversed()));
  assert.notEqual(mark,fingerprint(16,values));
  for(let i=0;i<5;i++){
    assert.notEqual(mark,fingerprint(15,values.with(i,pin(10))));
    for(const bad of [values[(i+1)%5],'0'.repeat(64),'7','',null])assert.throws(()=>fingerprint(15,values.with(i,bad)));
  }
  for(const bad of [0,-1,61,1.5,'15',undefined])assert.throws(()=>fingerprint(bad,values));
  for(const bad of [null,[],values.slice(1),values.concat(pin(6))])assert.throws(()=>fingerprint(15,bad));
});

test('a two-sided receipt must fall strictly between the proof and the comparison, even with clock error',()=>{
  const early={at:1000,error:15,mark:pin(1),point:{expires:1300}};
  const check=(received,seen=1200,now=1300,e=early,mark=early.mark)=>receipt(e,mark,received,seen,now);
  check(1031);check(1169);
  for(const t of [1000,1030,1170,1300,1150.5,NaN])assert.throws(()=>check(t));
  assert.throws(()=>check(1100,1200,1199));
  assert.throws(()=>check(1100,1200,1300,early,pin(2)),/file set/);
  assert.throws(()=>check(1100,1200,1300,{...early,point:{expires:1100}}));
  assert.throws(()=>check(1100,1200,Infinity));
});

test('each beacon and execution field independently vetoes a disagreement',()=>{
  const p=reference.path[0];
  equalPoint(p,{...p});
  for(const key of ['slot','root','height','hash','stateRoot']){
    assert.throws(()=>equalPoint(p,{...p,[key]:String(p[key])+'0'}),/conflicting checkpoint/);
    const q={...p};delete q[key];
    assert.throws(()=>equalPoint(q,q));
  }
});

test('the earliest expiry wins, including during a read. Neither a late receipt nor a clock rollback renews it',()=>{
  // Arithmetic test. Intentionally later selection time than in the archived run.
  const p=reference.path[0],sig=stamp(p.signature),held=sig+20,seen=held+100,begin=seen+40;
  const early={purpose:'local',at:held,tip:{...p,signatureSlot:p.signature},point:{expires:begin+150},error:15};
  const pair={later:p,latestUseExclusive:begin+120};
  const c={seen,target:p.slot,targetRoot:p.root,error:15,until:begin+160};
  const check=(e=early,b=pair,config=c,end=begin)=>expectedEnd(e,b,config,begin,end);
  assert.equal(check(),begin+120);
  for(const [e,b,q,n] of [[early,pair,c,120],[{...early,point:{expires:begin+10}},pair,c,10],
      [early,pair,{...c,until:begin+2},2]]){
    assert.equal(check(e,b,q,begin+n-1),begin+n);
    assert.throws(()=>check(e,b,q,begin+n),/expired/);
  }
  for(const change of [{purpose:'example'},{at:seen-30},{at:sig+14},{error:1},
    {tip:{...early.tip,signatureSlot:p.slot}},{tip:{...early.tip,stateRoot:pin(2)}}])assert.throws(()=>check({...early,...change}));
  assert.throws(()=>check(early,{...pair,later:{...p,signature:p.slot}}));
  assert.throws(()=>check(early,pair,{...c,seen:begin+1}));
  assert.throws(()=>check(early,pair,c,begin-1));
});

test('reject a changed order, changed bound, reused source, skipped crossing or old return before using archives',async()=>{
  await withExample(async({args,early,extension,mark,policy,proof,keep})=>{
    const built=plan(args);
    assert.deepEqual(built.first,early);
    assert.equal(built.rounds.length,1);
    assert.equal(built.rounds[0].cfg.c.target,11886592);
    assert.equal(built.check.expected.slot,11880544);
    assert.equal(built.live,false);
    for(const wrong of [args.with(0,'automatic'),args.with(1,'015'),args.with(1,'16'),
      args.with(2,pin(3)),args.with(3,'0123'),args.slice(0,14),args.slice(0,-1),
      [...args,'extra'],args.with(0,'current'),[...args,'--',...extension],
      args.with(-1,'x'.repeat(4097)),args.with(-9,early[1]),args.with(-17,'11886624')]){
      assert.throws(()=>plan(wrong));
    }
    const fake=early.map((x,i)=>i>1&&i%2?pin(i):x);
    const fresh=fingerprint(15,fake.filter((x,i)=>i%2));
    const initial=[...args.slice(0,14).with(0,'current'),fresh,'1798373480',...fake,...args.slice(14)];
    assert.equal(plan(initial).live,true);
    assert.throws(()=>plan(initial.with(14,mark)),/receipt/);
    assert.throws(()=>plan(initial.with(15,'1798373494')),/receipt/);
    assert.throws(()=>plan(initial.with(15,'1798372718')),/receipt/);
    for(const i of [1,3,5,7,9]){
      const replacement=fake.with(i,i===1?pin(30):early[i]);
      const changed=initial.with(16+i,replacement[i]).with(14,
        fingerprint(15,replacement.filter((x,k)=>k%2)));
      assert.throws(()=>plan(changed),/preserve/);
    }
    await assert.rejects(audit(initial),/expired or inconsistent clock/);
    await assert.rejects(audit(['mark','15',...early]),/outside policy/);
    await assert.rejects(audit(args.with(6,early[4])),/outside fingerprint/);
    // A previous report, even with a new checksum, cannot replace a station.
    const bad=encode(reference);
    const change=args.with(6,keep(bad)).with(7,hash(bad));
    const repin=fingerprint(15,change.slice(4,14).filter((x,i)=>i%2));
    await assert.rejects(audit(change.with(2,repin)),/wrong station/);
    assert.equal(policy.purpose,'example');
    assert.ok(proof.frame.at<built.received);
  });
});

test('the same source policy cannot count another delivery as a new pair',async()=>{
  await withExample(async({args,early,mark})=>{
    assert.throws(()=>plan(['current',...args.slice(1,14),mark,'1798373480',...early,...args.slice(14)]),/receipt/);
    assert.throws(()=>plan(['historical',...args.slice(1,14),...early,...args.slice(14)]));
    assert.throws(()=>plan([...args,'--']));
  });
});
