import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {summarize} from './summary.mjs';

const files=['source','stored','transfer'].map(n=>resolve(n+'.test.mjs'));
const raw='mock confidential value';
function fake(){
  const events=[];
  [14,18,5].forEach((total,i)=>{
    for(let j=1;j<=total;j++)events.push({type:'test:pass',data:{nesting:0,
      file:files[i],name:raw+' '+j,details:{error:new Error(raw)}}});
  });
  events.push({type:'test:summary',data:{success:true,counts:{tests:37,passed:37}}});
  return events;
}
async function check(events){
  const r=await summarize(events,files);
  assert.ok(!r.line.includes(raw)&&!files.some(p=>r.line.includes(p)));
  return r;
}
test('a full software check can never claim custody',async()=>{
  const r=await check(fake());
  assert.equal(r.complete,true);
  assert.match(r.line,/total 37\/37 · checks passed · no custody or outage claim$/);
});
test('report only the first fixed group and index even after another failure',async()=>{
  const items=fake();
  items[15].type=items[34].type='test:fail';
  items[15].data.details.error=new Error('untrusted '+raw);
  const r=await check(items);
  assert.equal(r.complete,false);
  assert.match(r.line,/total 35\/37 · first incomplete stored 2 ·/);
});
for(const [label,alter] of [
  ['no events',q=>q.splice(0)],
  ['no final event',q=>q.pop()],
  ['repeated summary',q=>q.push(q.at(-1))],
  ['cancelled summary',q=>q.at(-1).data.success=false],
  ['different total',q=>q.at(-1).data.counts.tests++],
  ['unrecognized file',q=>q[17].data.file=raw],
  ['duplicate',q=>q[3]=q[1]],
  ['nested',q=>q[25].data.nesting=1],
  ['extra outcome',q=>q.splice(5,0,q[0])],
  ['omitted outcome',q=>q.splice(5,1)],
  ['skipped',q=>q[31].data.skip=raw],
  ['deferred',q=>q[31].data.todo=raw]
])test('refuse '+label,async()=>{
  const items=fake();alter(items);
  assert.equal((await check(items)).complete,false);
});
