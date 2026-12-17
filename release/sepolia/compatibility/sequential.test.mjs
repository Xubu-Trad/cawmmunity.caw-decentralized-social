import test from 'node:test';
import assert from 'node:assert/strict';
import {required,fits,study} from './sequential.mjs';

test('reproduce the 120 observations and check both state boundaries and the later minimum',()=>{
  const {passed,permutations:p,samples}=study();
  assert.deepEqual(passed,[8,0,0,24,0,24,0,24]);
  assert.equal(new Set(p.map(r=>r.order.join(''))).size,24);
  assert.equal(samples[0].simultaneous,'NO_SPLIT');
  assert.equal(samples[1].simultaneous,'ALL_SPLITS');
  for(const [order,e,s] of [['0123',22777216,36704000],['3012',30777216,33704000]]){
    const peak=p.find(r=>r.order.join('')===order).peak;
    assert.deepEqual([peak.execution,peak.state,peak.chargedE,peak.chargedS],[e,s,18000000,8000000]);
  }
});

test('exhaustively compare earlier consumption with an item-by-item budget',()=>{
  const options=[];
  for(let limit=1;limit<=3;limit++)for(let execution=0;execution<=limit;execution++)
    for(let state=0;state<=limit;state++)options.push({limit,execution,state});
  let comparisons=0;
  for(const a of options)for(const b of options){
    const rows=[a,b];
    const peak=required(rows);
    for(let x=0;x<=6;x++)for(let y=0;y<=6;y++){
      const yes=x>=a.limit&&y>=a.limit&&x-a.execution>=b.limit&&y-a.state>=b.limit;
      assert.equal(x>=peak.execution&&y>=peak.state,yes);
      comparisons++;
    }
  }
  assert.equal(comparisons,41209);
});

test('the tighter dimension can change at the transaction cap',()=>{
  const rows=[{limit:33704000,execution:12000000,state:0},{limit:11882000,execution:0,state:0}];
  const needed=required(rows);
  assert.deepEqual([needed.executionAt,needed.stateAt],[2,1]);
  assert(fits(rows,23882000,33704000));
  assert(!fits(rows,23881999,33704000));
  assert(!fits(rows,23882000,33703999));
});

test('invalid charges and resource limits cannot be credited',()=>{
  const row={limit:30000000,execution:0,state:1};
  for(const bad of [[],new Array(65).fill(row),[{...row,limit:0}],
    [{...row,execution:16777217}],[{...row,state:30000001}],[{...row,execution:0.5}],
    [{...row,state:-1}],[{...row,limit:2**32}],[{...row,state:NaN}]])assert.throws(()=>required(bad));
  assert.throws(()=>fits([row],-1,3));
  assert.throws(()=>fits([row],3,2**53));
});
