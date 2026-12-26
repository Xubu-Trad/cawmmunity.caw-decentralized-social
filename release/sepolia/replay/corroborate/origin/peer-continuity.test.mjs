import assert from 'node:assert/strict';
import {refusedByCommittee} from '../reader-failure.mjs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {split,onward,bindPair,finish} from './peer-continuity.mjs';
import {stamp,encode} from './collect.mjs';
import {heldSegment,signatureObserved} from '../witness.mjs';

const f=p=>fileURLToPath(new URL(p,import.meta.url));
const obj=p=>JSON.parse(readFileSync(f(p)));
const hash=x=>'0x'+x.repeat(64);
const pin=x=>x.repeat(64);
const slot=11875744,t=stamp(slot),root=hash('5'),expected={slot,root};
const prior={signedSlot:slot-96,signedRoot:hash('1'),observedAt:t-250,
  signatureSlot:slot-31,execution:12412752};
const step={gap:false,pin:pin('2'),proof:pin('3')};
const item={signedSlot:slot,signedRoot:root,checkpoint:slot,fingerprint:step.pin,priorRoute:[12412842,12412754],
  prior:{slot:prior.signedSlot,root:prior.signedRoot},execution:12412842,observedAt:t+975,signedAt:t+990,
  signatureSlot:slot+66,minimum:481,participants:481,rotations:0,stateRoot:hash('6'),parentHash:hash('7')};
const proof={header:item.parentHash,height:item.execution,slot,stateRoot:item.stateRoot,
  proofSha256:step.proof,checkpoint:step.pin,earlierSlot:prior.signedSlot,earlierRoot:prior.signedRoot,
  proofs:4,observedAt:t+1005,readersAgree:true,scope:'HISTORICAL_ONLY'};
const earlier={mode:'two-clients',first:t+810,at:t+855,point:{slot:slot-64,finalized:slot},
  tip:{root,slot,participants:464,signatureSlot:slot+65,height:proof.height,hash:proof.header,stateRoot:proof.stateRoot}};
const input=['historical','trace','15','earlier','peer',pin('a'),'1797824934','short',pin('b'),
  'state',pin('c'),'later','first',pin('d'),'gap','second',pin('e'),pin('f'),'until',String(slot),root];

test('predeclare the endpoint, distinct pins, a prior root and paired samples after a gap',()=>{
  const plan=split(input);
  assert.deepEqual(plan.expected,expected);
  assert(!plan.live&&plan.plan.length===2);
  for(const argv of [input.with(0,'current'),input.with(1,'control'),input.with(2,'61'),
    input.with(17,'gap'),input.with(16,pin('c')),input.with(15,'first'),input.with(18,'missing'),
    input.with(19,String(slot+1)),input.with(20,'-'),input.slice(0,-3),input.slice(0,-1)])
    assert.throws(()=>split(argv));
});

test('check time bounds, ancestry, rotation count and ordered evidence',()=>{
  const check=(edits={},before=prior)=>onward(before,{...item,...edits},step,t+1050,15);
  check();
  for(const edits of [{signedAt:t+3600},{minimum:341},{rotations:1},{priorRoute:[12412842,12412756]},
    {prior:{slot:prior.signedSlot,root:hash('a')}},{participants:513},{signatureSlot:slot},
    {fingerprint:pin('c')},{observedAt:t+1000},{checkpoint:slot-32}])assert.throws(()=>check(edits));
  assert.throws(()=>check({},{...prior,observedAt:item.observedAt-30}));
  // A new round cannot start before both holders finish the prior proof.
  assert.throws(()=>check({},{...prior,closedAt:item.observedAt-30}));
  assert.throws(()=>check({},{...prior,closedAt:prior.observedAt-1}));
  check({},{...prior,closedAt:item.observedAt-31});
  for(const changes of [{proofs:2},{stateRoot:hash('c')},{observedAt:t+1785},
    {header:hash('8')},{proofSha256:pin('7')},{earlierRoot:root},{observedAt:item.observedAt}])
    assert.throws(()=>bindPair(prior,item,{...proof,...changes},step,15,t+1850));
  bindPair(prior,item,proof,step,15,t+1100);
});

test('fresh proof alone cannot renew a stale claim or replace a conflicting outside tip',()=>{
  const at=(end,first=earlier,goal=expected,live=true)=>finish(item,proof,first,t+1050,end,live,15,goal);
  assert.equal(at(t+1784),t+1785);
  assert.equal(at(t+4000,null,expected,false),t+1785);
  assert.throws(()=>at(t+1785));
  assert.throws(()=>at(t+1000));
  assert.throws(()=>at(t+1060,null));
  assert.throws(()=>at(t+1060,{...earlier,mode:'control'}));
  assert.throws(()=>at(t+1060,{...earlier,at:item.observedAt-30}));
  assert.throws(()=>at(t+1060,null,{slot:slot+32,root},false));
  assert.throws(()=>at(t+1060,null,{slot,root:hash('a')},false));
  for(const change of [{root:hash('a')},{signatureSlot:slot+66},{stateRoot:hash('2')},{hash:hash('b')}])
    assert.throws(()=>at(t+1060,{...earlier,tip:{...earlier.tip,...change}}));
});

test('two local client pairs require five separately pinned files and the later signed proof',()=>{
  const data=['policy',pin('1'),'left',pin('2'),'right',pin('3'),'hold',pin('4'),'signed',pin('5')];
  const args=['current','local-pair','15',...data,...input.slice(3)];
  const plan=split(args);
  assert.equal(plan.mode,'local-pair');
  assert(plan.live);assert.deepEqual(plan.data,data);
  for(const change of [args.with(4,pin('a')),args.with(10,pin('3')),
    args.filter((_,i)=>i!==8),args.with(1,'control')])assert.throws(()=>split(change));
  const goal={...earlier,mode:'local-pair'};
  assert.equal(finish(item,proof,goal,t+1050,t+1060,true,15,expected),t+1785);
  assert.throws(()=>finish(item,proof,{...goal,tip:{...goal.tip,signatureSlot:item.signatureSlot}},
    t+1050,t+1060,true,15,expected));
});

const original=obj('holder-check/direct-historical.json').result;
const base='reopened/fourteen/',tag='dfac365c617c4b3e6ae7d397a3373bb9db71d6da30a93d4db3137af49cc9c54d';
test('four real transitions and five ancestry headers no longer require the builder period store',async()=>{
  const read=prev=>heldSegment(f(base+'checkpoint'),f(base+'choice.json'),tag,prev);
  const ok=await read(original);
  assert.deepEqual([ok.signedSlot,ok.rotations,ok.minimum,ok.participants,ok.priorRoute.length],
    [11875552,4,478,481,5]);
  await assert.rejects(read({...original,root:hash('a')}));
  await assert.rejects(read({...original,hash:hash('b')}));
});

test('Go checks the raw committee packets and keeps the older single-transition mode strict',()=>{
  const r=obj(base+'checkpoint/witness.json');
  const pieces=[r.start.data,...r.steps.map(s=>s.update.data),r.tip.data];
  function check(steps,op='--held-span',begin=original){
    const input=Buffer.concat(steps.map(encode));
    const p=spawnSync('go',['run','-mod=readonly','.',op,String(begin.slot),begin.root],{
      input,cwd:f('../../onboard/chain/'),timeout:120000,env:{...process.env,GOFLAGS:'',
        GOPROXY:'off',GOWORK:'off',GOTOOLCHAIN:'local',CGO_ENABLED:'0'}});
    assert.ifError(p.error);
    assert(p.status!==null);
    if(p.status===0)return JSON.parse(p.stdout).Rotations;
    assert(refusedByCommittee(p),'committee reader did not return its rejection');
    return false;
  }
  assert.equal(check(pieces),4);
  assert.equal(check(pieces,'--held-root'),false);
  assert.equal(check(pieces.toSpliced(2,1)),false);
  assert.equal(check(pieces.toSpliced(2,0,pieces[1])),false);
  assert.equal(check([...pieces,pieces.at(-1)]),false);
  const one=obj('reopened/fifteen/checkpoint/witness.json');
  const lane=[one.start.data,one.tip.data];
  const start=obj('reopened/fifteen/choice.json');
  assert.equal(check(lane,'--held-root',start),0);
  assert.equal(check(lane,'--held-span',start),false);
});

test('apply the full clock margin to every signed step and outside stop',()=>{
  const signed=stamp(item.signatureSlot);
  const stepAt=(age,error=15)=>onward(prior,{...item,observedAt:signed-5,signedAt:signed+age},
    step,t+1150,error);
  for(const error of [1,15,60]){
    assert.throws(()=>stepAt(error-1,error),/sample clock or age/);
    stepAt(error,error);
    stepAt(error+1,error);
  }
  const check=age=>finish(item,proof,{...earlier,first:t+740,at:stamp(earlier.tip.signatureSlot)+age},
    t+1050,t+1060,true,15,expected);
  assert.throws(()=>check(14),/ambiguous order/);
  assert.equal(check(15),t+1785);
});

test('a retained signature needs a known margin and the time of the actual signed sample',()=>{
  const at=stamp(slot+66);
  for(const error of [undefined,null,0,-5,1.5,61,'15',NaN])assert.equal(signatureObserved(slot+66,at+90,error),false);
  for(const value of [0,'123',Infinity,NaN,Number.MAX_SAFE_INTEGER])assert.equal(signatureObserved(value,at+90,15),false);
  assert.equal(signatureObserved(slot+66,at+14,15),false);
  assert.equal(signatureObserved(slot+66,at+15,15),true);
  assert.equal(signatureObserved(slot+66,at+16,15),true);
});
