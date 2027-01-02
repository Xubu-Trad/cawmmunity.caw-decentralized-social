// Historical packets only. Useful for a partial review without Go. This
// file cannot produce a station receipt or satisfy the two-reader gate.
import assert from 'node:assert/strict';
import test from 'node:test';
import {example} from './standing-fixture.mjs';
import {preflight,compareReader} from './standing-source.mjs';
import {direct} from './cold-holder.mjs';

test('Node alone replays all three public finality updates from the same earlier bootstrap',()=>{
  const {input,now}=example(),{origin,before,after}=input;
  const {peer,prior}=origin;
  const {expected}=preflight(input,now,false);
  for(const [i,{frame,transitions}] of [
    {frame:prior.early,transitions:prior.transitions},before,after
  ].entries()){
    const result=direct(peer,prior.bootstrap,frame,transitions);
    compareReader(expected[i],result);
    const other=i===0?after.frame.execution:prior.early.execution;
    assert.throws(()=>direct(peer,prior.bootstrap,{...frame,execution:other},transitions));
  }
});
