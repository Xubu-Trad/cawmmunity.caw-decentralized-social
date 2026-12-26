import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {photoExample,sampleTip,successive} from './photo-example.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {encode,bytes,rebuild} from './range-reader.mjs';
import {render} from './reading.mjs';

const lots=pieces(),latest=lots.at(-1).reference;
const saved=retainIntervals(lots,latest);
const raw=encode(saved.record),held=bytes(raw);
const open=(batch=lots,floor=latest,original=raw,ref=held)=>reopenIntervals(batch,floor,original,ref);
const token=x=>String(BigInt(x)*10n**18n);
const full=n=>{
  const {held,settings,round,reference}=successive(n);
  return rebuild(held,settings,round,reference);
};
function edit(part,index,replacement){
  return lots.map((lot,n)=>part===n?{...lot,held:lot.held.map((buf,i)=>i===index?replacement:buf)}:lot);
}
const rows=(part,index)=>lots[part].held[index].toString().trim().split('\n');
const combine=lines=>Buffer.from(lines.join('\n')+'\n');

test('five separated pieces reproduce a full archive under both encodings',()=>{
  const a=open(),other=pieces(undefined,'b'),r=retainIntervals(other,latest);
  const b=reopenIntervals(other,latest,encode(r.record),bytes(encode(r.record)));
  assert.equal(held,'6aa8f3c2fd8aff452723e931aca4be6254ebd639a76e769c4b98af73c29809a2');
  assert.equal(bytes(encode(r.record)),'d34e0a98e0a46114b87dc1185bf799f1c7d756fc243b3b92ad27e09264e82587');
  assert.equal(a.record.matched,'39c9296059a19dcda9a1226ce9aeb577381f96afad4fdb42cc780cb9e5a5f831');
  assert.equal(a.record.matched,b.record.matched);
  assert.notEqual(a.record.original,b.record.original);
  assert.deepEqual(a.book,full(17).book);
  assert.deepEqual(a.book,b.book);
  assert.deepEqual(a.summary,b.summary);
  assert.deepEqual(a.summary.heights,[11,12,15,16,17]);
  assert.deepEqual(a.summary.storageSlots,[36,36,39,39,39]);
  const s=a.summary;
  assert.deepEqual([s.receipts,s.names,s.posts,s.actions,s.transfers,s.fullyFundedWriterTransfers,
    s.adjacentStorageHeightsForTransfers,s.postCreditsWithThreeDifferentRoles],[24,2,3,6,2,2,2,1]);
  for(const k of ['selectedNameRequested','allHeightsStorageChecked','independentCustody','operatorSeparationVerified',
    'referenceAuthenticated','builderOutageProved','networkPayerKnown','transactionReplay','publicFinality',
    'signingEnabled','release'])assert.equal(s[k],false);
  for(const who of ['mist','fern']){
    const first=render(a.page(who)),second=render(b.page(who));
    assert.ok(first.equals(second));
    assert.ok(first.toString().includes("connect-src 'none'"));
  }
  assert.throws(()=>a.page('unseen'));
  assert.throws(()=>open(other));
  const old=photoExample();
  assert.equal(JSON.parse(old.held[1].toString().trim().split('\n').at(-1)).hash,sampleTip);
});

test('keep writer, holder at reCAW and holder after the second sale distinct',()=>{
  const result=open(),m=result.page('mist'),f=result.page('fern');
  assert.deepEqual(m.checkpoints.map(t=>[t.height,t.epoch,t.credit,t.stake,t.pending]),[
    [11,'1',token(51900),token(100),token(5400)],[12,'2',token(51900),token(100),token(5400)],
    [15,'2',token(45900),token(100),token(2000)],[16,'3',token(45900),token(100),token(2000)],
    [17,'3',token(75900),token(100),token(8000)]]);
  const [writer,payee,,buyer]=m.checkpoints.map(p=>p.owner);
  const post=m.posts.find(p=>p.sequence===1),later=m.posts.find(p=>p.sequence===3);
  const pick=k=>m.actions.find(a=>a.kind===k);
  const echo=pick('recaw');
  assert.equal(new Set([writer,payee,buyer]).size,3);
  assert.equal(post.originalWriter,writer);
  assert.equal(post.reactions,2);
  assert.equal(later.originalWriter,payee);
  assert.equal(pick('like').recipientAtAction,writer);
  assert.deepEqual([echo.post,echo.recipientAtAction,echo.recipientNow,echo.actorHolder,echo.recipientEpoch],
    [post.id,payee,buyer,f.owner,'2']);
  assert.deepEqual([echo.charge,echo.direct,echo.pool],[token(4000),token(2000),token(2000)]);
  assert.equal(echo.network,null);
  assert.equal(pick('follow').recipientAtAction,buyer);
  assert.equal(pick('follow').post,null);
  assert.equal(m.owner,buyer);
  assert.equal(m.direct,token(27600));
  assert.equal(m.rewards,token(13400));
  assert.ok(m.posts.every(p=>p.photo&&p.currentHolder===buyer));
  assert.ok(f.posts.some(p=>p.reference==='unchecked'&&!p.replyTo));
  assert.ok(f.actions.some(a=>a.kind==='recaw'&&a.recipientAtAction===payee&&a.recipientNow===buyer));
});

test('reject an intact older position, a real alternative tip and cross-round substitutions',()=>{
  const old=lots.slice(0,-1),oldPin=old.at(-1).reference;
  const prior=encode(retainIntervals(old,oldPin).record);
  assert.throws(()=>open(old,latest,prior,bytes(prior)),/outside tip/);
  assert.throws(()=>open(lots,latest,prior,held),/record mismatch/);
  assert.throws(()=>open(lots,latest,prior,bytes(prior)),/inventory/);
  const fork=pieces(undefined,'a','b'),forkPin=fork.at(-1).reference;
  const alternative=retainIntervals(fork,forkPin);
  assert.notEqual(forkPin,latest);
  assert.notEqual(alternative.record.matched,saved.record.matched);
  assert.throws(()=>open(fork));
  assert.throws(()=>open(fork,forkPin),/inventory/);
  assert.throws(()=>open([...lots.slice(0,-1),fork.at(-1)],forkPin),/broken boundary/);
  assert.throws(()=>open([...lots.slice(0,3),{...lots[3],held:fork[3].held},lots[4]]));
  assert.throws(()=>open([...lots.slice(0,2),...lots.slice(3)]));
  assert.throws(()=>open([lots[1],lots[0],...lots.slice(2)]));
  assert.throws(()=>open([{...lots[0],round:lots[1].round},...lots.slice(1)]));
  assert.throws(()=>open([{...lots[0],reference:lots[2].reference},...lots.slice(1)]));
  assert.throws(()=>open([lots.at(-1)]));
  assert.throws(()=>open(Array(9).fill(lots.at(-1))));
  assert.throws(()=>open(lots,'0'.repeat(64)));
  assert.throws(()=>open(lots,latest,raw,'0'.repeat(64)));
});

test('never repair an intervening gap by substituting the final balance or an adjacent proof',()=>{
  const batch=rows(2,2);
  for(const [i,j,bad] of [
    [0,0,encode('0x1')],[1,1,lots[0].held[1]],[2,1,combine(rows(2,1).slice(1))],
    [2,2,combine([...batch,batch[0]])],[2,2,combine(batch.slice(1))],
    [2,3,lots[4].held[3]],[2,4,lots[4].held[4]],
    [3,2,encode([])],[4,4,combine(rows(4,4).slice(1))],
    [4,3,combine([...rows(4,3),rows(4,3)[0]])]
  ])assert.throws(()=>retainIntervals(edit(i,j,bad),latest));
  for(let n=0;n<lots.length;n++)for(let i=0;i<5;i++)
    assert.throws(()=>open(edit(n,i,Buffer.alloc(0))));
  assert.throws(()=>open(edit(2,1,Buffer.alloc((8<<20)+1))));
  assert.throws(()=>open(edit(0,0,Buffer.alloc(65))));
  const other=edit(1,2,combine([...rows(1,2),'']));
  assert.throws(()=>open(other),/inventory/);
  assert.throws(()=>open(lots,latest,Buffer.from('[]'),held));
});
