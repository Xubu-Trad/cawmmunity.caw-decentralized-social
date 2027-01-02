import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes} from '../range-reader.mjs';
import {timeline} from './account-timeline.mjs';
import {hold,lesson,pins,sample,unpack} from './one-name.mjs';
import {invented} from './build-one-name.mjs';

const open=()=>unpack(sample());
const name=()=>'mist';
test('published archive regenerates byte for byte from the public fixture',()=>{
  assert.ok(invented().equals(sample()));
});
test('three distinct roles, correct action order and no double counted credit',()=>{
  const r=timeline(open(),pins,name);
  assert.deepEqual(r.actions.map(a=>a.kind),['publish','like','publish','recaw','follow']);
  assert.deepEqual(r.posts.map(p=>p.sequence),[1,3]);
  assert.deepEqual(r.handoffs.map(t=>[t.period,t.measured]),[['2',true],['3',true]]);
  const a=r.actions[3];
  assert.equal(a.writer,r.handoffs[0].from);
  assert.equal(a.recipientAtAction,r.handoffs[0].to);
  assert.equal(a.recipientNow,r.handoffs[1].to);
  assert.equal(a.recipient,r.posts[0].name);
  assert.equal(a.direct,'2000000000000000000000');
  assert.equal(BigInt(a.direct)+BigInt(a.pool),BigInt(a.charge));
  assert.equal(r.actions[0].creditedToSelection,false);
  assert.equal(r.actions[4].writer,null);
  assert.equal(r.current.credit,'75900000000000000000000');
  assert.equal(r.current.pending,'8000000000000000000000');
  assert.equal(r.originalSaveConfirmed,false);
  for(const k of ['selectorToProvider','transactionAssociation','independentCustody','originAuthenticated',
    'preOutageCustodyProved','builderOutageProved','eligibleForWitness','signingEnabled','publicFinality','release'])
    assert.equal(r.scope[k],false);
});
test('never ask for the spelling if a file, proof or retained reference is missing',()=>{
  let asked=0;
  const reject=(input,refs=pins)=>assert.throws(()=>timeline(input,refs,()=>{asked++;return name()}));
  for(const key of ['outside','original','inventory'])reject(open(),{...pins,[key]:undefined});
  for(let i=0;i<5;i++){
    const input=open();
    input.ordinary.splice(i,1);
    reject(input);
  }
  for(const h of [11,12,15,16]){
    const input=open();
    input.proofs.delete(h);
    reject(input);
  }
  const bad=open();
  bad.proofs.set(16,bad.proofs.get(15));
  reject(bad);
  assert.equal(asked,0);
});
test('a coherent replacement passes its own invented pins and fails all three earlier pins separately',()=>{
  const other=unpack(invented('b'));
  const own={outside:bytes(other.card),original:bytes(other.original),inventory:bytes(other.inventory)};
  const second=timeline(other,own,name),first=timeline(open(),pins,name);
  assert.notEqual(second.current.owner,first.current.owner);
  const amounts=r=>r.points.map(({height,epoch,credit,stake,direct,rewards,pending})=>
    [height,epoch,credit,stake,direct,rewards,pending]);
  assert.deepEqual(amounts(first),amounts(second));
  for(const key of Object.keys(pins)){
    const refs={...own,[key]:pins[key]};
    assert.throws(()=>timeline(other,refs,name));
  }
});
test('report exposes no address, selector or post text and keeps the hold explicit',()=>{
  const text=lesson();
  assert.match(text,/Here all 2000 from the pool also accrue to that name as rewards/);
  assert.ok(text.includes('blocks 14 -> 15: credit 41900 -> 45900 (+4000 total)'));
  assert.match(text,/matching display cannot identify a holder/);
  assert.ok(text.startsWith(hold));
  assert.match(text,/END \/ FICTIONAL CHECK ONLY \/ ON HOLD\n$/);
  assert.doesNotMatch(text,/0x|mist|fern|lantern|[a-f0-9]{40}/i);
  assert.match(text,/17 \| 3 \| 75900 \| 100 \| 27600 \| 13400 \| 8000/);
});
