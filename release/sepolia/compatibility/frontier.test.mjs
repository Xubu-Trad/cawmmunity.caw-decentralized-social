import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {experiment,capacityPairs,possible} from './frontier.mjs';
import {study} from './sequential.mjs';

test('ahdmesh R-03, four hypothetical proposals and both dimensions',()=>{
  const d=experiment();
  assert.deepEqual(d,JSON.parse(readFileSync(new URL('frontier.json',import.meta.url))));
  assert.equal(d.comparisons,864);
  assert.deepEqual(d.free.frontier,[
    {execution:21966000,state:36304000,witnesses:['1230','2130']},
    {execution:27882000,state:35704000,witnesses:['2310']},
    {execution:28777216,state:33704000,witnesses:['3210']}
  ]);
  assert.deepEqual(d.free.separate,[21966000,33704000]);
  assert.equal(d.free.separateFits,false);
  assert.equal(d.dependency.orders,1);
  assert.deepEqual(d.dependency.frontier,[{execution:22777216,state:36704000,witnesses:['0123']}]);
  assert(!possible(d.free,...d.free.separate));
  assert(!possible(d.minimal,8,8));
  assert(possible(d.minimal,8,13)&&possible(d.minimal,13,8));
  for(const group of [d.free,d.dependency,d.minimal]){
    for(const p of group.frontier){
      assert(possible(group,p.execution,p.state));
      assert(!possible(group,p.execution-1,p.state));
      assert(!possible(group,p.execution,p.state-1));
    }
  }
});

test('all 64 forward dependency graphs match direct enumeration at each boundary',()=>{
  const {rows,permutations}=study();
  const pairs=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  for(let mask=0;mask<64;mask++){
    const restrictions=pairs.filter((_,i)=>mask&(1<<i));
    const d=capacityPairs(rows,restrictions);
    const accepted=permutations.filter(({order:o})=>restrictions.every(([i,j])=>o.indexOf(i)<o.indexOf(j)));
    assert.equal(d.orders,accepted.length);
    for(const {peak:p} of permutations)for(const x of [0,1])for(const y of [0,1]){
      const e=p.execution-x,s=p.state-y;
      assert.equal(possible(d,e,s),accepted.some(v=>e>=v.peak.execution&&s>=v.peak.state));
    }
  }
});

test('invalid limits and orderings cannot supply a feasible pair',()=>{
  const {rows}=study();
  for(const deps of [[[0,1],[1,0]],[[1,1]],[[0,1],[0,1]],[[4,0]],[[1,0.5]],[[1,-1]],[[1]]])
    assert.throws(()=>capacityPairs(rows,deps));
  for(const r of [[],Array(9).fill(rows[0]),[{...rows[0],execution:-1}]]){
    assert.throws(()=>capacityPairs(r));
  }
  for(const n of [0.5,-1,Number.MAX_VALUE])assert.throws(()=>possible(capacityPairs(rows),n,2));
});
