import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,edge,reading} from './continue.mjs';
import {request} from './continued-receipts.mjs';

const k=x=>x.toString(16).padStart(64,'0');
const base=['policy','history','one',k(1),'two',k(2),'three',k(3),k(31),
  'four',k(4),k(41),'five',k(5),k(51),'six',k(6),'seven',k(7),k(71)];
const eighth=['eight',k(8),k(81)];
const params=['verify','8','tenderly',...base,...eighth];
const online=['--online','8','tenderly','eight',...base];
const receipt=['--both',k(40),'pieces',...params];

test('reopen the original seven and require the explicit outside count',()=>{
  const saved=parse(params),live=parse(online);
  assert.equal(saved.total,8);
  assert.deepEqual(saved.base,['verify','tenderly',...base]);
  assert.deepEqual(live.base,saved.base);
  assert.deepEqual(saved.steps,[{i:8,dir:'eight',pin:k(8),storage:k(81),obtain:false}]);
  assert.equal(live.steps[0].obtain,true);
  const nine=parse(['--online','9','tenderly','nine',...base,...eighth]);
  assert.deepEqual(nine.steps.map(x=>x.obtain),[false,true]);
  assert.equal(nine.previous.size,13);
  assert.deepEqual(parse(['current','9','tenderly',...base,...eighth,'nine',k(9),k(91)]).steps.map(x=>x.i),[8,9]);
});

test('no implicit rollback, extra suffix, missing proofs, substituted mode or route',()=>{
  for(const arg of [online.slice(0,-1),params.slice(0,-1),[...params,'nine'],
    [...online,k(47)],...['+8','08','8e0','7','9','17','8.0'].map(s=>params.with(1,s)),
    online.with(0,'online'),online.with(2,'panda')])assert.throws(()=>parse(arg));
});

test('each designated directory and digest has only one role',()=>{
  for(const arg of [online.with(3,'./two'),online.with(3,'seven'),params.with(-3,'x/../one'),
    params.with(-2,k(1)),params.with(-1,k(81).slice(1)),params.with(-1,k(7)),
    params.with(-1,k(8)),params.with(-2,k(71)),params.with(-2,k(41)),
    ['verify','9','tenderly',...base,...eighth,'nine',k(9),k(81)]])
    assert.throws(()=>parse(arg));
});

test('receipt copies always follow a retained chain and pinned local engine',()=>{
  assert.equal(request(receipt).action,'--both');
  assert.deepEqual(request(['--join',k(40),'a','b',...params]).dirs,['a','b']);
  for(const arg of [receipt.with(0,'--store'),receipt.with(1,''),['--both',k(40),'x',...online],
    ['--join',k(40),'a','./a',...params],receipt.slice(0,-1)])assert.throws(()=>request(arg));
});

const recent='RECENT_RELATIVE_TO_CALLER_ROOT';
const slot=8192*1445;
const start=1655733600+slot*12;
const old={signedSlot:slot-128,signedRoot:'0x'+k(7),signatureSlot:slot-96,observedAt:start-300};
const policy={slot:old.signedSlot,root:old.signedRoot,child:90};
const tip={prior:{slot:old.signedSlot,root:old.signedRoot},checkpoint:slot,signedSlot:slot+32,
  signatureSlot:slot+33,observedAt:start+800,execution:200,priorRoute:[200,90],
  signaturesAgree:true,verifiedAncestry:true,parentHash:'0x'+k(9),
  fingerprint:k(8),rotations:[{from:1444,to:1445}]};
const witness={earlierSlot:old.signedSlot,earlierRoot:old.signedRoot,slot,observedAt:start+855,
  proofs:4,readersAgree:true,scope:recent,child:policy.child,checkpoint:k(8),header:tip.parentHash,
  height:200,providers:['publicnode','tenderly'],proofSha256:k(81),stateRoot:'0x'+k(100)};

test('match both heads and the intervening committee when the signed tip runs ahead',()=>{
  edge(old,policy,tip,witness,'current',start+3600);
  for(const change of [{rotations:[]},{rotations:[{from:1445,to:1446}]},{signatureSlot:slot},{signatureSlot:slot+32},{signedSlot:slot+1},
    {signaturesAgree:false},{prior:{slot:old.signedSlot,root:'other'}},{priorRoute:[200,91]},
    {execution:201},{parentHash:'another'},{fingerprint:k(9)},{verifiedAncestry:false},
    {observedAt:start+856}])
    assert.throws(()=>edge(old,policy,{...tip,...change},witness,'current',start+900),JSON.stringify(change));
});

test('pair cannot switch provider, time, child, root, archived height or observation',()=>{
  for(const patch of [{earlierRoot:'0x'+k(9)},{providers:['publicnode','panda']},{providers:[]},
    {providers:['tenderly','publicnode']},{height:201},{slot:slot+32},{child:89},{header:'other'},
    {readersAgree:false},{proofs:3},{observedAt:start+4000},{checkpoint:k(1)}])
    assert.throws(()=>edge(old,policy,tip,{...witness,...patch},'current',start+900));
});

test('a historical check may outlive the observation but never upgrades it to current',()=>{
  const w={...witness,scope:'HISTORICAL_ONLY'};
  edge(old,policy,tip,w,'verify',start+40000);
  assert.throws(()=>edge(old,policy,tip,w,'current',start+901));
  assert.throws(()=>edge(old,policy,tip,witness,'current',start+3601));
  assert.throws(()=>edge(old,policy,tip,{...w,observedAt:start+3601},'verify',start+40000));
});

test('check the clock again before releasing a receipt report',()=>{
  const entry={schema:'caw/sepolia/continued/1',scope:recent,network:11155111,checkpoints:8,
    latest:witness,additional:[{proof:k(81)}]};
  assert.deepEqual(reading(entry,start+3600),{height:200,hash:tip.parentHash,
    timestamp:start-12,stateRoot:witness.stateRoot});
  for(const t of [start-1,start+820,start+3601,undefined])assert.throws(()=>reading(entry,t));
  for(const patch of [{scope:'HISTORICAL_ONLY'},{checkpoints:9},{additional:[{proof:k(82)}]},
    {network:1},{latest:{...witness,proofs:3}}])
    assert.throws(()=>reading({...entry,...patch},start+900));
});
