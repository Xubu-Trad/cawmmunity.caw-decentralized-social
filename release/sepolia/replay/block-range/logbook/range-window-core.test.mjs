import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ordinary} from '../state/pieces.mjs';
import {boundary,phases,sample,check,seal} from './range-window-core.mjs';
import {rebuild} from './range-reader.mjs';
import {attend,reopen,context,stage,recordPin,answer,reveal} from './range-pair.mjs';
import {observe} from './watch-core.mjs';
import {unpack} from './recover.mjs';
import {fixture} from './splice-fixture.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {earlier,later}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

function dataAt({settings,round,held}){
  const {blocks,proofs}=unpack([held[1],held[3]],settings.end);
  const entry={settings,round,tip:blocks.get(settings.end)[0].hash.slice(2)};
  const calls=[];
  const serve=async (method,args)=>{
    calls.push([method,args]);
    const [a,b,n]=args;
    if(method==='eth_chainId'){assert(!args.length);return '0xaa36a7'}
    if(method==='eth_getBlockByNumber'){
      assert.equal(args.length,2);assert.equal(b,false);
      return structuredClone(blocks.get(Number(a))[0]);
    }
    assert.equal(method,'eth_getProof');assert.equal(args.length,3);
    assert.deepEqual(b,[]);assert.equal(Number(n),settings.end);
    return structuredClone(proofs.find(row=>row.address===a));
  };
  return {entry,blocks,proofs,calls,serve};
}
async function paired(){
  const a=dataAt(earlier),b=dataAt(later);
  const old=await observe(a.entry,null,a.serve);
  b.blocks.delete(11);
  const next=await observe(b.entry,old,b.serve);
  return {a,b,old,next};
}
const h=x=>x.toString(16).padStart(64,'0');
const T=1800000000000;
async function station(itinerary){
  const {b,old,next}=await paired(),log=[],rows=[],held=[],calls=[];
  const x={watch:next,prior:old,revision:'1'.repeat(40),mode:itinerary?'mixed-practice':'practice',itinerary,
    station:h(31),roster:h(32),ports:[32341,32342],error:30,witness:log,pins:[],statement:null};
  const plan=context(x.mode,x.revision,12,next.round,next.reference,itinerary);
  const inputs=['a','b'].map((n,i)=>[plan,n,h(41+i),h(51+i),h(61+i)]);
  const ready=inputs.map((v,i)=>reopen(...v,h(71+i),itinerary?x.mode.slice(6):x.mode));
  const append=(data,s)=>{const r=stage(log,plan,T+s*1000,25,data);log.push(r);x.pins.push(recordPin(r))};
  const clock=s=>{let i=0;return ()=>{i+=2;return {begin:T+s*1000+i,tick:10000+s*1000+i}}};
  const read=(port,m,args)=>{calls.push([port,m,args]);return b.serve(m,args)};
  const refused=port=>{calls.push([port]);return 'ECONNREFUSED'};
  const measure=async s=>{
    const phase=phases[rows.length];
    assert.equal(boundary(phase),log.length);
    const {row}=await sample(x,phase,rows,held,{clock:clock(s),read,refused});
    rows.push(row);held.push(seal(row));
  };
  const live=async()=>{
    await measure(0);
    append(inputs.map(v=>attend(...v)),1);
    append(ready,2);
    await measure(3);
    x.statement=h(90);
  };
  return {x,rows,log,held,calls,read,clock,refused,append,measure,live,ready};
}
async function finish(s,wrong=false){
  const {x,log,held,append,measure,ready}=s;
  await measure(4);
  append(wrong?h(86):held[2],5);
  append(h(91),6);
  const outcomes=ready.map((card,i)=>{
    // Rebuild the whole book and select offline from the invented history.
    const copy=later.held.map(r=>Buffer.from(r));
    const recovery=rebuild(copy,later.settings,later.round,later.reference);
    const one=rebuild(copy,later.settings,later.round,later.reference).byName('mist');
    assert.equal(recovery.book.programAndHistory,x.watch.reference);
    return answer(log,card,recovery.book,one,h(100+i));
  });
  append(outcomes.map(r=>r.held),7);
  await measure(8);
  append(outcomes.map((r,i)=>reveal(log,ready[i],r)),9);
  await measure(10);
}
test('an earlier observer, two routes, two private local reconstructions, six witness events',async()=>{
  const s=await station();
  await s.live();await finish(s);
  const {x,rows,held,calls}=s;
  const result=check(x,'end',rows,held);
  assert.deepEqual([result.priorBlocks,result.blocks,result.privateResultsCompared,
    result.matchedHeaderRounds,result.refusalRounds],[11,12,2,2,3]);
  for(const k of ['independentCustody','authenticatedOrigin','authenticatedClock',
    'continuousOutageProved','builderOutageProved','eligibleForWitness','publicFinality',
    'selectedNameRequested','approval','release','signingEnabled'])assert.equal(result[k],false);
  assert.deepEqual(calls.slice(0,8),[0,1].flatMap(()=>x.ports.flatMap(n=>
    [[n,'eth_chainId',[]],[n,'eth_getBlockByNumber',['0xc',false]]])));
  assert.deepEqual(calls.slice(8),[0,1,2].flatMap(()=>x.ports.map(n=>[n])));
  assert(!/mist|fern|activityName|writerAtPriorEpoch|eth_getProof|eth_getReceipt/i
    .test(JSON.stringify([result,rows,calls])));
  for(const i of [0,1,2,3,4]){
    const own=held.slice();own[i]=h(110+i);
    assert.throws(()=>check(x,'end',rows,own));
  }
  for(let i=0;i<6;i++){
    const pins=x.pins.slice();pins[i]=h(120+i);
    assert.throws(()=>check({...x,pins},'end',rows,held));
  }
  for(const change of [{station:h(151)},{roster:h(152)},{revision:'b'.repeat(40)},
    {ports:[32342,32341]},{ports:[32341,32341]},{ports:[80]},{ports:[65536]},
    {statement:h(153)},{prior:null},{error:1},{mode:'reopened'}]){
    assert.throws(()=>check({...x,...change},'end',rows,held));
  }
  for(const point of ['watch','prior']){
    for(const f of ['headers','programs','seal','tip','reference']){
      const bad={...x[point],[f]:['headers','programs'].includes(f)?Buffer.from('{}\n'):h(160)};
      assert.throws(()=>check({...x,[point]:bad},'end',rows,held));
    }
  }
  assert.throws(()=>check(x,'end',rows.slice(0,-1),held.slice(0,-1)));
  assert.throws(()=>check(x,'held',rows,held));
});
test('an omitted, reset, timing-out or still live route is inconclusive',async()=>{
  const s=await station();await s.live();
  const {x,clock,rows,held,read,refused}=s;
  for(const code of ['ETIMEDOUT','ECONNRESET','OPEN','ENETUNREACH',null]){
    const callback=n=>n===x.ports[0]?refused(n):code;
    await assert.rejects(sample(x,'closed',rows,held,{clock:clock(4),read,refused:callback}),/inconclusive/);
  }
  await assert.rejects(sample({...x,statement:null},'closed',rows,held,{clock:clock(4),read,refused}));
  await assert.rejects(sample({...x,station:h(180)},'closed',rows,held,{clock:clock(4),read,refused}));
  await assert.rejects(sample(x,'held',rows,held,{clock:clock(4),read,refused}));
  for(const time of [2,3.04,908]){
    await assert.rejects(sample(x,'closed',rows,held,{clock:clock(time),read,refused}));
  }
  for(const offset of [-10000,-200,200,300000]){
    const current=clock(4);
    await assert.rejects(sample(x,'closed',rows,held,{clock:()=>{
      const t=current();return {...t,tick:t.tick+offset};
    },read,refused}));
  }
  assert.equal(rows.length,2);
});
test('an unrelated cutoff digest cannot be attached to a fresh comparison',async()=>{
  const s=await station();await s.live();
  await assert.rejects(finish(s,true),/cutoff not bound/);
  assert.equal(s.rows.length,3);
});
test('a chain number, reported hash or concurrent service is insufficient',async()=>{
  const {x,clock,rows,held,read,refused}=await station();
  for(const choice of ['chain','number','data','hash']){
    const wrong=async (...a)=>{
      const value=await read(...a);
      if(typeof value==='string')return choice==='chain'?'0x1':value;
      if(choice==='number')value.number='0xb';
      if(choice==='data')value.stateRoot='0x'+h(188);
      if(choice==='hash')value.hash='0x'+h(189);
      return value;
    };
    await assert.rejects(sample(x,'start',rows,held,{clock:clock(0),read:wrong,refused}));
  }
  assert.equal(rows.length,0);
});

test('exact clock edges and one millisecond beyond, without retrying a listener',async()=>{
  // One independent simulated observation per case. Never write or reuse an attempt.
  const s=await station();await s.live();
  const {x,rows,held,read}=s,prior=rows.at(-1),tolerance=2*x.error;
  for(const [gap,offset,internal,allowed,visits] of [
    [tolerance,0,0,false,0],[tolerance+1,0,0,true,2],
    [150,tolerance,0,true,2],[150,tolerance+1,0,false,2],
    [150,-tolerance,0,true,2],[150,-tolerance-1,0,false,2],
    [150,0,tolerance,true,2],[150,0,tolerance+1,false,2],
    [150,0,-tolerance,true,2],[150,0,-tolerance-1,false,2],
  ]){
    let samples=0,calls=0;
    const clock=()=>{
      const d=samples++===0?0:100;
      return {begin:prior.end+gap+d,tick:prior.tock+gap+d+offset+(d?internal:0)};
    };
    const op=sample(x,'closed',rows,held,{clock,read,refused:()=>{calls++;return 'ECONNREFUSED'}});
    if(allowed)assert.equal((await op).row.phase,'closed');
    else await assert.rejects(op,/wait for local uncertainty|overlap, pause or clock jump|unstable clock/);
    assert.equal(calls,visits);assert.equal(samples,visits===0?1:2);
  }
  assert.equal(rows.length,2);
});

test('a mixed window binds the outside itinerary before any observation',async()=>{
  const s=await station(h(801));
  const {x,clock,read,refused,rows,held,calls}=s;
  for(const override of [{itinerary:undefined},{itinerary:x.watch.reference},{mode:'practice'}])
    await assert.rejects(sample({...x,...override},'start',rows,held,{clock:clock(0),read,refused}));
  assert.equal(calls.length,0);
  await s.live();
  const baseline=calls.length;
  await assert.rejects(sample({...x,itinerary:h(802)},'closed',rows,held,{clock:clock(4),read,refused}));
  assert.equal(calls.length,baseline);
  await finish(s);
  assert.equal(check(x,'end',rows,held).mode,'mixed-practice');
  for(const override of [{itinerary:h(802)},{mode:'practice',itinerary:undefined},{mode:'mixed-reopened'}])
    assert.throws(()=>check({...x,...override},'end',rows,held));
});
