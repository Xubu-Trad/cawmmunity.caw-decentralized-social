import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {start,extract,grants,rehearse,status,view} from './approvals.mjs';

const original=JSON.parse(readFileSync(new URL('expected.json',import.meta.url)));
const cases=extract(original);
test('both cancellations leave exactly two approvals in this observation',()=>{
  assert.equal(cases.length,2);
  for(const c of cases){
    const s=start(c);
    assert.deepEqual(view(s),{active:['name','payment'],helperMayMoveName:true,
      paymentLimit:'700',closed:true,realChange:false});
    assert.throws(()=>rehearse(s,'operator'));
    assert.throws(()=>rehearse(s,'unrelated'));
    const left=rehearse(s,'payment');
    assert.equal(view(left).paymentLimit,'0');
    assert(view(left).helperMayMoveName);
    assert.equal(view(s).paymentLimit,'700');
    assert.throws(()=>rehearse(left,'payment'));
  }
});
test('the two transfer grants can each outlive the other in the preview',()=>{
  let orders=0;
  function explore(s,left){
    const r=view(s);
    assert.deepEqual(r.active,left);
    assert.equal(r.closed,true);
    assert(!r.realChange);
    assert.equal(r.paymentLimit,left.includes('payment')?'700':'0');
    assert.equal(r.helperMayMoveName,left.includes('operator')||left.includes('name'));
    if(!left.length)orders++;
    for(const key of left){
      const next=rehearse(s,key);
      assert.equal(status(next,key),'cleared');
      explore(next,left.filter(x=>x!==key));
    }
  }
  for(const c of cases)explore(start(c,true),grants);
  assert.equal(orders,12);
});
test('missing or contradictory evidence cannot populate the checklist',()=>{
  for(const update of [
    x=>x.clearance.pop(),x=>x.observations.push(...x.observations),
    x=>x.observations.find(t=>t.label===cases[0].label).before.standingFromSeller=true,
    x=>x.observations.find(t=>t.label===cases[1].label).before.paymentAllowance='0',
    x=>x.clearance[0].cancelled=false,x=>x.publicTransactions=1
  ]){
    const r=structuredClone(original);update(r);assert.throws(()=>extract(r));
  }
});
