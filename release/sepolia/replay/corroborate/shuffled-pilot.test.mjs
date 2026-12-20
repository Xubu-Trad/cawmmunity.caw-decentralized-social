import test from 'node:test';
import assert from 'node:assert/strict';
import {divide,splitRequest,place} from './shuffled-pilot.mjs';
import {later} from './acquire-accounts.mjs';

const k=x=>x.toString(16).padStart(64,'0');
const pair={height:later,stateRoot:'0x'+k(4)};
const live={height:later+500,stateRoot:'0x'+k(5)};
const full=['--read','route','proofs','--join',k(7),'body','receipts','verify','8','tenderly',
  'policy','history','one',k(1),'two',k(2),'three',k(3),k(31),
  'four',k(4),k(41),'five',k(5),k(51),'six',k(6),'seven',k(7),k(71),'eight',k(8),k(81)];
test('without a pilot proof the request planner does not guess three addresses or a balance',()=>{
  assert.deepEqual(place([],pair,live),[pair,live].map(r=>({height:r.height,need:['pilot'],projectionsKnown:false})));
});
test('malformed or extra evidence cannot be counted as partial coverage',()=>{
  for(const v of [Array(9).fill(null),[null],[{address:'0x'+'00'.repeat(20)}],{},null])
    assert.throws(()=>place(v,pair,live));
  assert.throws(()=>place([],pair,pair));
});
test('the minimal reader never fetches and requires four separate directories',()=>{
  assert.equal(splitRequest(full).mode,'--read');
  assert.equal(splitRequest(full.with(0,'--needs')).mode,'--needs');
  for(const t of [full.with(0,'--get'),full.with(3,'--both'),full.with(3,'--fetch'),full.with(7,'--online'),
    full.with(1,'./proofs'),full.with(1,'./receipts'),full.with(5,'x/../route'),full.slice(0,-1)])
    assert.throws(()=>splitRequest(t));
  assert.throws(()=>divide(['x','y',String(later+1),'x','z']));
  assert.throws(()=>divide(['x','y',String(later+4*8191+1),'z','w']));
});
