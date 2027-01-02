import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {constraints,crossing} from './crossing.mjs';
import {reopen,choices,compareSaved} from './crossing/replay.mjs';

const held=reopen();
const digest=b=>createHash('sha256').update(b).digest('hex');
const off=(inputs=held,values=choices)=>crossing('historical',values,inputs);
const change=(index,fn)=>{
  const x=JSON.parse(held[index]);
  fn(x);
  return held.with(index,Buffer.from(JSON.stringify(x)+'\n'));
};
const alter=s=>s.slice(0,-1)+(s.endsWith('1')?'2':'1');
const t=slot=>1655733600+12*slot;
const selection=constraints(choices);

test('recover both collected files exactly from shared public fields',()=>{
  assert.deepEqual(held.slice(6).map(digest),choices.slice(14));
  assert.equal(digest(held[2]),choices[12]);
  assert.equal(digest(held[5]),'8964fb5147988ba356de738a54db706367336d16fada3303a29d2388ba111b98');
  assert.equal(held[6].equals(held[7]),false);
  for(const k of ['first','second','earlier','steps','tip','update','execution'])
    assert.deepEqual(JSON.parse(held[6])[k],JSON.parse(held[7])[k]);
});
test('six changes and both local history links meet at one signed endpoint',async()=>{
  const report=await off();
  compareSaved(report);
  assert.equal(report.scope,'HISTORICAL_ONLY');
  assert.equal(report.checkedAt,null);
  assert.equal(report.deadlineMargin,null);
  assert.equal(report.announcementMarginToFinalizedSlot,264);
  assert.equal(report.downloads.agreedRotations.length,6);
  assert.equal(report.retained.later.participants,485);
  assert.equal(report.retained.later.height,12423025);
  assert.equal(report.retained.reusedProvedPeriodStart.bothHistoryContractsChecked,true);
  assert.equal(report.priorVotes,487);
  assert.equal(report.latestUseExclusive,1798374489);
  for(const k of ['timestampAuthenticated','sourceIndependenceEstablished','initialTrustEstablished',
    'independentCustody','provesContinuousBlockHistory','releaseEnabled'])assert.equal(report[k],false);
});

test('a commitment even one second too late cannot count as a pre-rotation record',()=>{
  const cutoff=t(selection.c.target)-selection.c.error;
  assert.doesNotThrow(()=>constraints(choices.with(13,String(cutoff-1))));
  assert.throws(()=>constraints(choices.with(13,String(cutoff))),/announcement/);
});
test('a later finalized slot cannot extend the pre-rotation deadline',()=>{
  const after=selection.c.target+32;
  const changed=choices.with(7,String(after)).with(9,String(t(after)+810));
  assert.throws(()=>constraints(changed.with(13,String(t(selection.c.target)))),/announcement/);
});
test('a transition file finished too late cannot count as pre-rotation evidence',async()=>{
  const bad=change(4,x=>x.end=t(selection.c.target)-selection.c.error);
  await assert.rejects(off(bad),/period evidence/);
});
test('unknown mode, missing evidence or excess bytes cannot succeed',async()=>{
  await assert.rejects(crossing('auto',choices,held),/mode/);
  await assert.rejects(off(held.slice(1)),/bounded/);
  await assert.rejects(off(held.with(5,Buffer.alloc(1048577))),/bounded/);
  assert.throws(()=>constraints(choices.slice(1)),/expected/);
});
test('do not accept duplicate or swapped receipts',async()=>{
  assert.throws(()=>constraints(choices.with(15,choices[14])),/distinct/);
  await assert.rejects(off(held.with(6,held[7]).with(7,held[6])),/checksum/);
  await assert.rejects(off(held.with(6,Buffer.concat([held[6],Buffer.from(' ')]))),/checksum/);
});
test('the outside observation must finish before either archive lookup',async()=>{
  const began=JSON.parse(held[5]).began;
  await assert.rejects(off(held,choices.with(9,String(began-30))),/outside the downloads/);
});
test('an observation made before the prepared period evidence is rejected',async()=>{
  const bad=change(4,x=>x.end=selection.c.seen-30);
  await assert.rejects(off(bad),/period evidence/);
});
test('refuse a previous signed observation that was already expired',async()=>{
  const bad=change(1,x=>x.end=t(11884544)+1785);
  await assert.rejects(off(bad),/previous signed point/);
});
test('a prior observation cannot borrow another signed point',async()=>{
  await assert.rejects(off(held.with(1,held[2])),/previous signed point/);
});
test('retained first bytes must still open the previously published digest',async()=>{
  await assert.rejects(off(held,choices.with(12,alter(choices[12]))),/outside fingerprint/);
});
test('a different selected root cannot inherit the same signed history',async()=>{
  await assert.rejects(off(held,choices.with(8,alter(choices[8]))),/unexpected end/);
});
test('the first collection after the rotation must recognize the original state root',async()=>{
  const bad=change(5,v=>v.records[1].value.data.finalized.root=alter(choices[8]));
  await assert.rejects(off(bad),/outside checkpoint conflict/);
});
test('a substituted earlier storage path cannot bridge the committee boundary',async()=>{
  const bad=change(4,v=>{v.blocks=JSON.parse(held[2]).blocks});
  await assert.rejects(off(bad));
});
test('recomputing a receipt cannot rescue a changed prior execution state',async()=>{
  const bad=change(1,x=>x.execution.stateRoot=alter(x.execution.stateRoot));
  await assert.rejects(off(bad));
});
test('a changed downloaded path still fails after supplying a matching checksum',async()=>{
  const bad=change(6,x=>x.steps.pop());
  await assert.rejects(off(bad,choices.with(14,digest(bad[6]))),/missing or extra committee/);
});
