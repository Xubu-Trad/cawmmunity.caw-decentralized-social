import test from 'node:test';
import assert from 'node:assert/strict';
import {readPoint} from '../outside-return.mjs';
import {audit,plan} from '../entry-crossing.mjs';
import {withReturn,compareReturn} from './continued.mjs';

test('carry the earlier outside example through two successive observed period changes',async()=>{
  const checked=await compareReturn();
  assert.deepEqual(checked.path.map(p=>p.slot),[11886592,11894784]);
  assert.deepEqual(checked.path.map(p=>p.changes),[6,7]);
  assert.equal(checked.observedTransitions,7);
});

test('a missing link, stale pair, changed start or late commitment cannot extend the earlier example',async()=>{
  await withReturn(({earlier,extra,full})=>{
    const ret=plan(full);
    assert.equal(ret.rounds.length,2);
    const start=earlier.lastIndexOf('--');
    const change=piece=>[...earlier,'--',...piece];
    assert.throws(()=>plan([...earlier.slice(0,start+1),...extra]),/non-adjacent/);
    assert.throws(()=>plan([...earlier,...earlier.slice(start)]),/non-adjacent/);
    assert.throws(()=>plan(change(extra.with(6,extra[6].slice(0,-1)+(extra[6].endsWith('0')?'1':'0')))),/older anchor/);
    assert.throws(()=>plan(change(extra.with(17,String(ret.rounds[1].cfg.changeAt-15)))),/incoming period/);
    assert.throws(()=>plan(change(extra.with(18,ret.rounds[0].cfg.one))),/reused/);
    assert.throws(()=>plan(full.with(0,'current')),/fresh pair/);
  });
});

test('the next bootstrap or latest report cannot stand in for its predecessor',async()=>{
  await withReturn(async({earlier,extra,keep})=>{
    const change=part=>[...earlier,'--',...part];
    await assert.rejects(audit(change(extra.with(2,extra[20]))));
    await assert.rejects(audit(change(extra.with(21,keep(readPoint(new URL('retained.json',import.meta.url)))))),/different observation/);
  });
});
