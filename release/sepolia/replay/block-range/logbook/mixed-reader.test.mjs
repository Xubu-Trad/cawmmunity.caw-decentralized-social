// These are invented controls. No keys, private archive, RPC or physical
// outage. The 12-height control below is a prefix of the 17-block fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {successive} from './photo-example.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {bytes,encode,rebuild} from './range-reader.mjs';
import {mixed,manifest} from './mixed-reader.mjs';
import {project} from './reading-model.mjs';
import {issue,corroborate,mixedReceipt} from './replacement-core.mjs';
import {render} from './reading.mjs';
import {attend,reopen,stage,reveal,profile,audit,context,recordPin,Difference,disclosed} from './range-pair.mjs';

const h=i=>i.toString(16).padStart(64,'0');
const revision='2'.repeat(40);
const pointsOf=lots=>lots.map(({settings,reference,round})=>({settings,reference,round}));
function configure(lots=pieces(undefined,'b'),all=successive(17)){
  const points=pointsOf(lots),latest=points.at(-1).reference;
  const before=encode(retainIntervals(lots,latest).record);
  const cfg={mode:'mixed-practice',revision,latest,expected:manifest(points,latest)};
  return [
    {...cfg,who:'a',points,ordinary:all.held,original:all.seal,receiptPin:bytes(all.seal)},
    {...cfg,who:'b',points:lots,original:before,receiptPin:bytes(before)}
  ];
}
function room(holders){
  const {plan}=holders[0],list=[];
  const log=value=>list.push(stage(list,plan,1800000000000+1000*list.length,10,value));
  const input=holders.map(({plan:other,seal},i)=>{
    assert.equal(plan,other);
    return [plan,'ab'[i],seal,h(11+i),h(21+i)];
  });
  const ready=input.map((p,i)=>reopen(...p,h(31+i),'practice'));
  log(input.map(v=>attend(...v)));
  log(ready);log(h(41));log(h(42));
  const id=recordPin(list[3]);
  const answer=(i,select)=>holders[i].hold(list,id,ready[i],select,h(51+i));
  return {log,list,ready,answer,id};
}
const [a,b]=configure();
const stores=[mixed(a),mixed(b)];

test('one terminal state and five proved intervals freeze before comparing both reconstructed histories',()=>{
  const {plan}=stores[0];
  const {log,list,ready,answer}=room(stores);
  assert.notEqual(stores[0].seal,stores[1].seal);
  const sealed=stores.map((s,i)=>{
    assert.deepEqual(s.summary.storageHeights,i?[11,12,15,16,17]:[17]);
    assert.equal(s.summary.receipts,24);assert.equal(s.summary.positiveTransfers,2);
    for(const k of ['independentCustody','initialTrustEstablished','builderOutageProved',
      'eligibleForWitness','release','publicFinality','transactionReplay','signingEnabled'])
      assert.equal(s.summary[k],false);
    let reads=0;
    const commitment=answer(i,()=>{reads++;return 'mist'});
    assert.equal(reads,1);
    assert.throws(()=>reveal(list,ready[i],commitment));
    return commitment;
  });
  assert.notEqual(sealed[0].held.seal,sealed[1].held.seal);
  log(sealed.map(v=>v.held));
  const open=sealed.map((v,i)=>reveal(list,ready[i],v));
  assert.deepEqual(open[0].result,open[1].result);
  log(open);
  assert.equal(audit(list,plan,recordPin(list[5]),'compare').length,6);
  assert.doesNotMatch(JSON.stringify(list),/mist|fern|holderAtView|epoch|withdraw|0x|image:|Post/i);
  assert.throws(()=>audit(list,plan,h(100),'compare'));
});

test('name stays unread until the outside challenge, right station and policy match',()=>{
  const {list,ready,answer,id}=room(stores);
  let reads=0;
  const spy=()=>{reads++;return 'mist'};
  for(const call of [
    ()=>stores[0].hold(list.slice(0,3),id,ready[0],spy,h(71)),
    ()=>stores[0].hold(list,id,ready[1],spy,h(71)),
    ()=>stores[1].hold(list,h(88),ready[1],spy,h(71)),
    ()=>stores[1].hold(list,id,ready[1],spy,id),
    ()=>stores[1].hold(list.with(0,{...list[0],at:list[0].at+1}),id,ready[1],spy,h(71))
  ])assert.throws(call);
  assert.equal(reads,0);
  assert.throws(()=>answer(0,()=>'fern'),/funded handoff/);
  assert.throws(()=>answer(1,()=>'absent'));
  assert.throws(()=>answer(1,()=>'mist/fern'));
  for(const mode of ['practice','reopened','linked-reopened','mixed-legacy','mixed-practice-extra'])
    assert.throws(()=>mixed({...a,mode}));
  for(const mode of ['mixed-reopened','mixed-practice'])assert.throws(()=>profile(mode,17));
  const p=a.points.at(-1);
  assert.notEqual(context('practice',revision,17,p.round,a.latest),stores[0].plan);
  const strict=context('mixed-reopened',revision,17,p.round,a.latest,a.expected);
  assert.notEqual(strict,stores[0].plan);
  assert.throws(()=>reopen(strict,'a',stores[0].seal,h(81),h(91),h(91),'reopened'));
});

test('a complete different branch, a missed payment and damaged transfer evidence stop the round',()=>{
  const fork=successive(17,'b');
  const swapped={...a,ordinary:fork.held,original:fork.seal,receiptPin:bytes(fork.seal)};
  assert.throws(()=>mixed(swapped),/outside reference/);
  const absent=a.ordinary[2].toString().trimEnd().split('\n').slice(1).join('\n')+'\n';
  assert.throws(()=>mixed({...a,ordinary:a.ordinary.with(2,Buffer.from(absent))}));
  for(const i of [0,1,2,3,4])assert.throws(()=>mixed({...a,ordinary:a.ordinary.with(i,Buffer.alloc(0))}));
  for(const c of [a,b]){
    assert.throws(()=>mixed({...c,receiptPin:h(800)}));
    assert.throws(()=>mixed({...c,expected:h(801)}));
    assert.throws(()=>mixed({...c,who:c.who==='a'?'b':'a'}));
    assert.throws(()=>mixed({...c,latest:c.points.at(-2).reference}));
  }
  const stops=a.points.with(1,{...a.points[1],reference:h(701)});
  assert.throws(()=>mixed({...a,points:stops,expected:manifest(stops,a.latest)}),/outside point/);
  for(const n of [0,1,2,3,4]){
    const p=b.points[n],lost={...p,held:p.held.with(4,Buffer.alloc(0))};
    assert.throws(()=>mixed({...b,points:b.points.with(n,lost)}));
  }
  const earlier=a.points.filter(p=>p.settings.end!==15);
  assert.throws(()=>mixed({...a,points:earlier,expected:manifest(earlier,a.latest)}),/adjacent/);
  const other=b.points.with(4,{...b.points[4],held:fork.held});
  assert.throws(()=>mixed({...b,points:other}));
  assert.throws(()=>manifest(a.points.toReversed(),a.latest));
});

test('same terminal name with different planned histories is still a disagreement',()=>{
  const other=configure(pieces([11,12,14,15,16,17],'b'))[1];
  const B=mixed(other);
  const {list,id,ready}=room(stores);
  assert.notEqual(B.plan,stores[0].plan);
  let reads=0;
  assert.throws(()=>B.hold(list,id,ready[1],()=>{reads++;return 'mist'},h(81)));
  assert.equal(reads,0);
  const p=a.points.at(-1);
  assert.throws(()=>context('mixed-practice',revision,17,p.round,a.latest));
  assert.throws(()=>context('practice',revision,17,p.round,a.latest,a.expected));
});

test('a reCAW pays the middle holder and missing pictures cannot replace the writer or the new holder',()=>{
  const fresh=a.points.at(-1);
  const result=rebuild(a.ordinary,fresh.settings,fresh.round,a.latest);
  const A=project(result.book,result.byName('mist'),fresh.settings.binding);
  const found=reopenIntervals(b.points,b.latest,b.original,b.receiptPin);
  const {checkpoints,...B}=found.page('mist');
  assert.deepEqual(A,B);
  assert.equal(checkpoints.length,5);
  const echo=A.actions.find(e=>e.kind==='recaw');
  const post=A.posts.find(p=>p.id===echo.post);
  assert.equal(new Set([post.originalWriter,echo.recipientAtAction,echo.recipientNow]).size,3);
  assert.equal(post.currentHolder,echo.recipientNow);
  assert.equal(echo.recipientAtAction,checkpoints[2].owner);
  assert.equal(echo.charge,String(4000n*10n**18n));
  assert.equal(echo.direct,echo.pool);
  assert.equal(echo.network,null);
  assert.ok(A.posts.every(p=>p.photo&&p.body.length));
  assert.ok(found.page('fern').posts.some(p=>p.reference==='unchecked'&&p.replyTo===null));
});

test('only two valid frozen openings can produce a private mismatch category',()=>{
  for(let m=1;m<8;m++){
    const {list,ready,id,log}=room(stores);
    const answers=ready.map((card,i)=>disclosed(card,id,{
      book:h(i&&(m&1)?411:311),
      account:h(i&&(m&2)?412:312),
      activity:h(i&&(m&4)?413:313)
    },h(601+i)));
    const both=answers.map(a=>a.opening);
    log(answers.map(a=>a.held));
    const labels=['book','account','activity'].filter((_,j)=>m&(1<<j));
    assert.throws(()=>log(both),e=>e instanceof Difference&&
      e.message==='different independent answers ('+labels.join(', ')+')');
    for(const i of [0,1]){
      assert.throws(()=>log(both.with(i,{...both[i],mask:h(800)})),
        e=>!(e instanceof Difference)&&!e.message.includes('activity'));
    }
    assert.equal(list.length,5);
  }
});

function retain(){
  const {log,list,ready,answer}=room(stores);
  const locked=[0,1].map(i=>answer(i,()=>'mist'));
  log(locked.map(v=>v.held));
  const openings=locked.map((v,i)=>reveal(list,ready[i],v));
  const frozen=list.slice();
  log(openings);
  const pins=list.map(recordPin);
  const x={mode:a.mode,revision,height:17,round:a.points.at(-1).round,
    reference:a.latest,itinerary:a.expected,pins};
  const tickets={witness:issue(x,list),a:corroborate(x,openings[0],'a',frozen),
    b:corroborate(x,openings[1],'b',frozen)};
  return {x,tickets,saved:mixedReceipt(x,tickets),list,openings};
}

test('fresh readers match the three earlier records without a directory, old opening or converted archive',()=>{
  const {x:{pins},tickets,saved}=retain();
  let selections=0;
  const pages=configure().map(cfg=>mixed(cfg).restore(pins,tickets,saved,()=>{
    selections++;
    return 'mist';
  }));
  assert.equal(selections,2);
  assert.deepEqual(pages[0],pages[1]);
  const page=pages[0],e=page.actions.find(s=>s.kind==='recaw'),row=page.posts.find(r=>r.id===e.post);
  assert.equal(page.reopenedComparison,true);
  assert.equal(page.reopenedPractice,true);
  assert.equal(page.linked,false);
  assert.equal(row.currentHolder,page.owner);
  assert.equal(e.recipientNow,page.owner);
  assert.equal(new Set([row.originalWriter,e.recipientAtAction,page.owner]).size,3);
  assert.ok(row.body.length&&row.photo);
  assert.equal(e.charge,(4000n*10n**18n).toString());
  assert.equal(e.direct,e.pool);
  const html=render(page).toString('utf8');
  assert.match(html,/connect-src 'none'/);
  const encoded=html.match(/<template id="view">([A-Za-z0-9+/=]+)<\/template>/)[1];
  assert.deepEqual(JSON.parse(Buffer.from(encoded,'base64').toString('utf8')),page);
  for(const value of [...pins,...Object.values(tickets),saved]){
    assert.ok(!html.includes(value)&&!JSON.stringify(page).includes(value));
  }
});

test('every private ticket, every external event and the retained bundle are required before a name',()=>{
  const {x,tickets,saved,list,openings}=retain();
  let reads=0;
  const spy=()=>{reads++;return 'mist'};
  for(const {restore} of stores){
    for(let i=0;i<6;i++){
      const pins=x.pins.with(i,h(1000+i));
      assert.throws(()=>issue({...x,pins},list));
      assert.throws(()=>restore(pins,tickets,saved,spy));
    }
    for(const role of Object.keys(tickets)){
      const altered={...tickets,[role]:h(4001)};
      assert.throws(()=>restore(x.pins,altered,saved,spy));
      delete altered[role];
      assert.throws(()=>restore(x.pins,altered,saved,spy));
    }
    assert.throws(()=>restore(x.pins,tickets,h(2026),spy));
    assert.throws(()=>restore(x.pins.slice(0,5),tickets,saved,spy));
    assert.throws(()=>restore(x.pins,{...tickets,a:tickets.b,b:tickets.a},saved,spy));
  }
  assert.equal(reads,0);
  const frozen=list.slice(0,5);
  assert.throws(()=>issue(x,frozen));
  assert.throws(()=>corroborate(x,openings[1],'a',frozen));
  assert.throws(()=>corroborate(x,openings[0],'a',list));
  assert.throws(()=>mixedReceipt({...x,mode:'practice'},tickets));
  // A consistently re-written checksum is not an answer to a replay.
  for(const role of Object.keys(tickets)){
    const altered={...tickets,[role]:h(6001)};
    assert.throws(()=>stores[0].restore(x.pins,altered,mixedReceipt(x,altered),spy),/disagrees/);
  }
  assert.equal(reads,3);
  assert.throws(()=>stores[1].restore(x.pins,tickets,saved,()=>'fern'),/funded handoff/);
});
