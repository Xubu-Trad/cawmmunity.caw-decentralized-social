import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {successive} from './photo-example.mjs';
import {bytes,encode,rebuild,names} from './range-reader.mjs';
import {retainIntervals} from './segments.mjs';
import {manifest} from './mixed-reader.mjs';
import {indexFor,losses,joint} from './joint-recovery.mjs';
import {reader} from './reading-control.mjs';
import {render} from './reading.mjs';

const full=successive(17),intervals=pieces(undefined,'b');
const points=intervals.map(({settings,round,reference})=>({settings,round,reference}));
const latest=full.reference,plan={points,latest,itinerary:manifest(points,latest)};
function keep(side,files,original){
  const receiptPin=bytes(original);
  return {files,original,receiptPin,index:indexFor(plan,side,files,original,receiptPin)};
}
const a=keep('a',[full.held],full.seal);
const b=keep('b',intervals.map(s=>s.held),encode(retainIntervals(intervals,latest).record));
function drop(source,...positions){
  const files=source.files.map(row=>row.slice());
  for(const [n,i] of positions)files[n][i]=null;
  return {...source,files};
}
const first=drop(a,[0,3],[0,4]),second=drop(b,[3,1],[3,2]);
const check=joint(plan,first,second);

test('missing terminal storage on one disk and the second transfer on the other',()=>{
  const {counts,read}=check;
  assert.throws(()=>rebuild(first.files[0],full.settings,full.round,full.reference));
  assert.throws(()=>retainIntervals(intervals.map((x,n)=>({...x,held:second.files[n]})),latest));
  assert.deepEqual([counts.missingA,counts.missingB,counts.receipts,counts.blocks,counts.checks],[2,2,24,17,5]);
  for(const key of ['independentCustody','initialTrustEstablished','builderOutageProved','soloRecovery',
    'eligibleForWitness','completeRecovery','signingEnabled','release','selectedNameRequested'])
    assert.equal(counts[key],false);
  assert.doesNotMatch(JSON.stringify(counts),/mist|fern|[0-9a-f]{40}/);
  assert.throws(()=>read(()=>'fern'),/funded handoff/);
  const view=read(()=>'mist');
  assert.equal(view.jointRecovery,true);
  assert.equal(view.reopenedComparison,undefined);
  assert.deepEqual(view.checkpoints.map(x=>[x.height,x.epoch]),[[11,'1'],[12,'2'],[15,'2'],[16,'3'],[17,'3']]);
  assert.deepEqual([view.credit,view.stake,view.direct,view.rewards,view.pending],
    [75900,100,27600,13400,8000].map(x=>String(BigInt(x)*10n**18n)));
  const r=view.actions.find(e=>e.kind==='recaw'),post=view.posts.find(p=>p.id===r.post);
  assert.equal(r.recipientNow,view.owner);
  assert.equal(r.recipient,post.name);
  assert.equal(new Set([post.originalWriter,r.recipientAtAction,view.owner]).size,3);
  assert.equal(post.currentHolder,view.owner);
  assert.equal(r.network,null);
  assert.equal(r.charge,String(4000n*10n**18n));
  assert.equal(r.direct,r.pool);
  assert.equal(render(view).toString().includes('Two damaged copies were needed.'),true);
  assert.throws(()=>render({...view,reopenedComparison:true}));
  assert.deepEqual(first.files[0].slice(3),[null,null]);
  assert.deepEqual(second.files[3].slice(1,3),[null,null]);
});

test('swapping losses, including rebuilding a complete column from reversed JSON-RPC intervals, gives the same Journal',()=>{
  const view=check.read(()=>'mist');
  for(const [lostA,lostB] of [
    [[[0,1],[0,2]],[[4,3],[4,4]]],
    [[[0,0],[0,1]],[[0,2],[1,2],[2,2],[3,2],[4,2]]],
    [[[0,2],[0,3]],[[0,1],[1,1],[2,1],[3,1],[4,1]]],
    [[[0,4]],[[0,0],[2,1],[2,2]]]
  ]){
    const result=joint(plan,drop(a,...lostA),drop(b,...lostB));
    assert.deepEqual(result.read(()=>'mist'),view);
  }
});
test('survey all 125 pairs of single missing files. no remedy for a shared gap or lost earlier proof',()=>{
  let possible=0,rejected=0,reads=0;
  for(let i=0;i<names.length;i++)for(let n=0;n<intervals.length;n++)for(let j=0;j<names.length;j++){
    const x=drop(a,[0,i]),y=drop(b,[n,j]);
    const status=losses(plan,x,y);
    const gap=i===j||(j>=3&&n<4);
    assert.equal(status.unavailable,Number(gap));
    assert.equal(status.attemptPossible,!gap);
    assert.equal(status.completeRecovery,false);
    if(gap){
      assert.throws(()=>joint(plan,x,y).read(()=>{reads++;return 'mist'}),/stop before selection/);
      rejected++;
    }else possible++;
  }
  assert.deepEqual([possible,rejected,reads],[68,57,0]);
});

test('reject present damage, index replacement, changed stops, role mix-up, new pins and an intact solo option',()=>{
  const changed=drop(first);
  changed.files[0][2]=Buffer.from(changed.files[0][2]);
  changed.files[0][2][1]^=1;
  assert.throws(()=>joint(plan,changed,second),/surviving file changed/);
  for(const [x,y] of [
    [first,{...second,index:a.index}],[{...first,receiptPin:b.receiptPin},second],
    [first,{...second,original:a.original}],[first,b],[a,second],[second,first]
  ])assert.throws(()=>joint(plan,x,y));
  const index=JSON.parse(b.index.toString());
  index.rows[3][2][2]='1'.repeat(64);
  assert.throws(()=>joint(plan,first,{...second,index:encode(index)}),/second inventory/);
  assert.throws(()=>joint({...plan,itinerary:'1'.repeat(64)},first,second));
  assert.throws(()=>joint({...plan,points:points.slice(1)},first,second));
  assert.throws(()=>indexFor(plan,'a',first.files,first.original,first.receiptPin));
  const fake=JSON.parse(b.original.toString());
  fake.stops[1].slots++;
  const original=encode(fake),receiptPin=bytes(original);
  const description={...JSON.parse(b.index.toString()),receiptPin};
  assert.throws(()=>joint(plan,first,{...second,original,receiptPin,index:encode(description)}),
    /checkpoint history differs/);
});

test('joint status, absent photos, lost references and three roles in both languages',()=>{
  const page=check.read(()=>'mist');
  reader(page,(by,click,find)=>{
    const list=by('list'),gap=by('gap');
    assert.equal(gap.hidden,false);
    assert.match(gap.textContent,/Two damaged copies/);
    assert.match(list.textContent,/Image absent/);
    assert.match(list.textContent,/灯をともす/);
    find(page.posts[0].bookmark+'x');
    assert.match(list.textContent,/Reference unavailable/);
    assert.doesNotMatch(list.textContent,/灯をともす/);
    click('actions');
    const echo=list.children.find(c=>c.textContent.includes('reCAW'));
    for(const address of new Set(page.checkpoints.map(x=>x.owner)))assert(echo.textContent.includes(address));
    assert.match(echo.textContent,/Original writer/);
    assert.match(echo.textContent,/Recipient at action/);
    assert.match(echo.textContent,/Holder at recovery/);
    click('locale');
    assert.match(gap.textContent,/破損した2つ/);
    assert.match(list.textContent,/実行時の受取人/);
    click('posts');assert.match(list.textContent,/本文は復元済み/);
  });
});

test('replay all 68 complementary pairs and check all 57 common holes',()=>{
const expected=check.read(()=>'mist');let good=0,gaps=0,reads=0;
for(let i=0;i<names.length;i++){
  for(let n=0;n<intervals.length;n++)for(let j=0;j<names.length;j++){
    const x=drop(a,[0,i]),y=drop(b,[n,j]);
    const gap=i===j||(j>=3&&n<4);
    const select=()=>{reads++;return 'mist'};
    if(gap){assert.throws(()=>joint(plan,x,y).read(select),/stop before selection/);gaps++}
    else{assert.deepEqual(joint(plan,x,y).read(select),expected);good++}
  }
}
assert.deepEqual([good,gaps,reads],[68,57,68]);
});
