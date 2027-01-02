import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stamp,encode,store} from './collect.mjs';
import {reserve} from './advance-first.mjs';
import {split,shortPath,convergence,reserved} from './aligned.mjs';

const k=i=>i.toString(16).padStart(64,'0');
const h=i=>'0x'+k(i);
const base=['--','verify','8','tenderly','policy','periods','one',k(1),'two',k(2),
  'three',k(3),k(31),'four',k(4),k(41),'five',k(5),k(51),'six',k(6),'seven',k(7),k(71),'eight',k(8),k(81)];
const data=['policy-a',k(20),'policy-b',k(21),'origin',k(22),'header',k(23),'direct',k(24)];
const tail=['against','gap',k(9),'pair',k(10),k(11),...base];
const slot=11875744;
const t=stamp(slot);
const input={mode:'control',error:15,first:t+790,at:t+795,
  point:{slot:slot-64,root:h(1),finalized:slot,height:110,hash:h(2),stateRoot:h(3),at:t+792},
  tip:{slot,root:h(4),signatureSlot:slot+65,participants:464,rotations:0,
    height:110,hash:h(2),stateRoot:h(3)}};
const scope='RECENT_RELATIVE_TO_CALLER_ROOT';
const chain={schema:'caw/sepolia/reopened-after-gap/1',network:11155111,scope,
  previous:8,checkpoints:10,initialTrustEstablished:false,independentCustody:false,
  publicTransactions:false,checked:[{pin:k(10),storage:k(11),slot,signedSlot:slot,
    root:h(4),signatureSlot:slot+66,observedAt:t+930,participants:481,fromGeth:347,execution:110}],
  latest:{slot,scope,observedAt:t+980,height:110,header:h(2),stateRoot:h(3),proofs:4,
    checkpoint:k(10),proofSha256:k(11),readersAgree:true}};
const a=['current','control','15',...data,...tail];
const earlier=['left',k(30),'right',k(32),'held',k(33)];

test('two different updates can attest the exact same finalized head',()=>{
  const x=convergence(input,chain,t+981,t+1000,true);
  assert.deepEqual(x.signatureSlots,[slot+65,slot+66]);
  assert.deepEqual(x.participants,[464,481]);
  assert.equal(x.expiresExclusive,t+1785);
  assert.equal(x.sources,'PUBLIC_PROOFS_ONLY');
  assert(!x.initialTrustEstablished&&!x.independentCustody&&!x.operatorIdentityVerified&&
    !x.publicTransactions&&!x.signingEnabled);
});
test('decline substitution at either end, a repeated update, or a change of signature order',()=>{
  for(const changes of [
    {root:h(5)},{slot:slot+32},{signedSlot:slot-32},{pin:k(61)},{storage:k(62)},
    {participants:341},{participants:513},{fromGeth:346},{observedAt:input.at+30},
    {signatureSlot:slot+1},{signatureSlot:slot+65},{signatureSlot:slot+130},
    {execution:111}
  ]){
    const altered=structuredClone(chain);
    Object.assign(altered.checked[0],changes);
    assert.throws(()=>convergence(input,altered,t+990,t+1000,true));
  }
  for(const q of [{header:h(5)},{stateRoot:h(6)},{slot:slot-32},{height:109},
    {readersAgree:false},{proofs:3},{scope:'HISTORICAL_ONLY'},{observedAt:t+1001}]){
    const altered=structuredClone(chain);
    Object.assign(altered.latest,q);
    assert.throws(()=>convergence(input,altered,t+990,t+1000,true));
  }
});
test('slow replay cannot extend freshness or select a different report mode',()=>{
  assert.throws(()=>convergence(input,chain,t+980,t+979,true));
  convergence(input,chain,t+981,t+1784,true);
  assert.throws(()=>convergence(input,chain,t+981,t+1785,true));
  assert.throws(()=>convergence(input,chain,t+981,t+1786,false));
  const old=structuredClone(chain);
  old.scope=old.latest.scope='HISTORICAL_ONLY';
  assert.equal(convergence(input,old,t+86400,t+90000,false).scope,'HISTORICAL_ONLY');
  assert.throws(()=>convergence(input,old,t+985,t+1000,true));
  old.latest.observedAt=t+1785;
  assert.throws(()=>convergence(input,old,t+86400,t+90000,false));
});
test('outside packet pins and the retained history are disjoint and explicit',()=>{
  assert.equal(split(a).data.length,10);
  assert.equal(split(['historical','two-clients','1',...earlier,...data,...tail]).data.length,16);
  for(const x of [a.with(1,'two-clients'),a.with(0,'--online'),a.with(2,'61'),a.with(2,'0'),
    a.with(4,k(9)),a.with(4,k(20+1)),a.with(4,k(1)),a.with(4,k(71)),a.with(4,k(0)),
    a.with(13,'-'),[...a,'against'],a.slice(0,-1)])assert.throws(()=>split(x));
});
test('later committee needs the rotation even if the finality header predates it',()=>{
  const q=structuredClone(input),z=structuredClone(chain);
  const newslot=1450*8192-64,delta=newslot-slot;
  for(const o of [q.tip,q.point,z.checked[0],z.latest]){
    for(const key of ['slot','finalized','signedSlot','signatureSlot'])if(key in o)o[key]+=delta;
    for(const key of ['at','observedAt'])if(key in o)o[key]+=12*delta;
  }
  q.first+=12*delta;q.at+=12*delta;
  const now=stamp(newslot)+1000;
  assert.throws(()=>convergence(q,z,now,now,true));
  q.tip.rotations=1;
  assert.throws(()=>convergence(q,z,now,now,true));
  z.checked[0].fromGeth=348;
  assert.equal(convergence(q,z,now,now,true).shortRotations,1);
});
test('an archived reservation alone or one made too late is insufficient',()=>{
  const {point,tip,first,error}=input;
  const hold={network:11155111,at:first-31,error,slot:point.slot,root:point.root,
    finalized:slot,signedRoot:tip.root};
  reserved('two-clients',hold,point,tip,first,error);
  for(const patch of [{network:1},{at:first-30},{error:14},{root:h(33)},{signedRoot:h(34)}])
    assert.throws(()=>reserved('two-clients',{...hold,...patch},point,tip,first,error));
  assert.throws(()=>reserved('control',hold,point,tip,first,error));
  assert.throws(()=>reserved('two-clients',null,point,tip,first,error));
});
test('two simulated captures must be reopened before any archived prefix',async t=>{
  const {file,record,origin}=await import('./operator-fixture.mjs');
  const w=mkdtempDisposableSync(join(tmpdir(),'caw-aligned-'));
  t.after(()=>w.remove());
  const write=(name,v)=>{const path=join(w.path,name);return [path,store(path,encode(v))]};
  const b=structuredClone(record);
  b.at++;b.began++;
  const x=write('first',record),y=write('second',b);
  const now=origin.began+86400;
  const p=reserve(record,x[1],b,y[1],1,origin.began-3,now,false);
  const outside=[...x,...y,...write('hold',p),file('origins.json'),
    'eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648',
    file('header-source.json'),'bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053',
    file('renewal/origin.json'),'be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d',
    file('renewal/header.json'),'38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f',
    file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b'];
  const cfg=split(['historical','two-clients','1',...outside,...tail]);
  const result=await shortPath(cfg,now);
  assert.equal(result.point.root,p.root);
  assert.equal(result.tip.root,p.signedRoot);
  await assert.rejects(shortPath({...cfg,live:true},now));
  await assert.rejects(shortPath({...cfg,data:[...y,...x,...outside.slice(4)]},now));
  await assert.rejects(shortPath({...cfg,data:outside.with(5,k(444))},now));
});

test('the earlier and later signature slots must both fit the uncertainty bound',()=>{
  const early=age=>({...input,at:stamp(input.tip.signatureSlot)+age});
  const replay=(source,target)=>convergence(source,target,t+981,t+1000,true);
  assert.throws(()=>replay(early(14),chain),/ambiguous order/);
  assert.equal(replay(early(15),chain).initialTrustEstablished,false);
  const late=age=>{
    const other=structuredClone(chain);
    other.checked[0].signatureSlot=slot+80;
    other.latest.observedAt=stamp(slot+80)+age;
    return other;
  };
  assert.throws(()=>replay(early(15),late(14)),/ambiguous order/);
  assert.equal(replay(early(15),late(15)).expiresExclusive,t+1785);
});
