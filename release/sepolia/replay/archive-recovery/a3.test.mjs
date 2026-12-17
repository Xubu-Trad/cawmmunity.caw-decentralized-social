import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sameEffect} from './a3.mjs';

// Test the reporting predicate only. Stored observations cannot establish execution.
const base=JSON.parse(readFileSync(new URL('./observed.json',import.meta.url))).subsets[1];
const sample={...base,rows:[15,7,14,6].map(n=>base.rows.find(x=>x.mask===n))};
test('historical observation has both positive and negative pairs',()=>sameEffect(sample));
const controls=[
  v=>{v.rows.pop()},v=>{v.rows.reverse()},v=>{v.rows[1].receipts.matched--},
  v=>{v.rows[0].receipts.logs++},v=>{v.rows[1].ethrex=false},v=>{v.rows[0].geth=false},
  v=>{v.rows[3].eels=undefined},v=>{v.rows[2].missing='a3'},v=>{v.rows[3].receipts={}},
  v=>{v.rows[2].included.push('ad0')},v=>{v.plan.reverse()},v=>{v.rows[1].inputSha256=v.rows[0].inputSha256}
];
test('missing rows, changed receipts, lost verdicts and misattribution stop comparison',()=>{
  for(const change of controls){
    const v=structuredClone(sample);
    change(v);
    assert.throws(()=>sameEffect(v));
  }
});

test('either omitted path is a valid first report when both were absent',()=>{
  const v=structuredClone(sample);
  v.rows[3].missing='a3';
  sameEffect(v);
  v.rows[3].missing='6c';
  assert.throws(()=>sameEffect(v));
});
