import test from 'node:test';
import assert from 'node:assert/strict';
import {rawData} from './custody-archive-fixture.mjs';
import {fromHistory} from './activity.mjs';
import {recoverRange,bindingOf} from './recover.mjs';
import {project} from './reading-model.mjs';
import {render} from './reading.mjs';

const sample=rawData('example'),binding=bindingOf(sample.roles);
const h=recoverRange(sample.raw,{end:12,tip:sample.parts.blocks.get(12)[0].hash,binding,
  origin:sample.parts.blocks.get(1)[0].parentHash});
const v=h.views.get(12),timeline=fromHistory(h);
const claimed=n=>'0x'+n.toString(16).padStart(64,'0');

// These tests isolate display logic. The browser exercise additionally
// obtains and rechecks complete terminal paths through the archive reader.
function state(name='mist'){
  const report={completeReceiptHistoryCompared:true,terminalValuesCompared:true,
    independentCustody:false,transactionAssociation:false,transactionReplay:false,
    eligibleForWitness:false,signingEnabled:false,blocks:12,receiptCount:h.receipts,
    actions:h.events.length,names:2,posts:2,reverted:1};
  const book=structuredClone({accounts:[...v.records.values()],events:h.events,changes:h.changes,report});
  const activity=timeline.byName(name);
  const account=book.accounts.find(a=>a.tokenId===activity.token);
  const x=structuredClone({account,activity,changes:h.changes.filter(c=>c.token===account.tokenId),report});
  return {book,x,read:()=>project(book,x,binding)};
}
function replaceBody({book,x},id,text){
  const p=book.accounts.flatMap(a=>a.posts??[]).find(a=>a.Sequence===id);
  p.Body=text;
  x.activity.posts.find(p=>p.Sequence===id).Body=text;
  if(x.account.posts?.some(p=>p.Sequence===id))x.account.posts.find(p=>p.Sequence===id).Body=text;
}

test('a prior recipient never follows a transfer retroactively',()=>{
  const view=state().read();
  assert.equal(view.posts.length,1);
  const p=view.posts[0],like=view.actions.find(e=>e.kind==='like');
  assert.notEqual(p.originalWriter,p.currentHolder);
  assert.equal(p.currentHolder,like.recipientNow);
  assert.equal(p.originalWriter,like.recipientAtAction);
  assert.equal(like.network,null);
  assert.equal(BigInt(like.direct)+BigInt(like.pool),BigInt(like.charge));
  assert.equal(p.bookmark,timeline.bookmark(p.id));
  assert.equal(view.changes[0].to,p.currentHolder);
  assert.equal(view.credit,v.records.get(view.name).Credit);
  assert(BigInt(view.pending)>0n);
});

test('dropping a post, ledger event, ownership change or selected action refuses the projection',()=>{
  for(const damage of [
    s=>s.book.events.pop(),s=>s.book.accounts[0].posts=null,s=>s.x.activity.posts=[],
    s=>s.x.changes=[],s=>s.x.account.owner=claimed(1),s=>s.x.activity.holderAtView=claimed(2),
    s=>s.x.activity.incoming[0].recipientHolder=claimed(3),s=>s.x.activity.outgoing=[],
    s=>s.x.activity.credit='0',s=>s.book.report.independentCustody=true,
    s=>s.book.events.reverse(),s=>s.book.report.transactionReplay=true
  ]){
    const s=state();damage(s);assert.throws(s.read);
  }
});

test('without verified transaction bodies the reply text and untrusted reference survive',()=>{
  const s=state('fern');
  const text='↳ '+claimed(1)+'\nمرحبا\n[image:sha256:'+'a'.repeat(64)+']';
  replaceBody(s,2,text);
  const p=s.read().posts[0];
  assert.equal(p.replyTo,null);
  assert.equal(p.reference,'unchecked');
  assert.equal(p.photo,'a'.repeat(64));
  assert.equal(p.body,text.split('\n[')[0]);
});

function joined(){
  const s=state('fern');
  // Stand-ins for already associated events. Never accepted by the CLI.
  for(const r of [s.book.report,s.x.report]){
    r.transactionAssociation=true;
    r.signaturesChecked=r.receiptCount;
    r.bodyBlocks=r.blocks;
  }
  const e=s.book.events;
  s.book.network=Array.from({length:h.receipts});
  for(const [i,row] of e.entries()){
    row.network={height:row.height,index:row.receiptIndex,hash:claimed(i+1),ok:true,
      block:row.blockHash,networkPayer:'0x'+'66'.repeat(20),networkChargeWei:'21',
      priceWei:'3',gasUsed:'7'};
  }
  s.x.activity.outgoing=structuredClone(e.filter(a=>a.actor===s.x.account.tokenId).reverse());
  return s;
}
test('a lost, self or later reference cannot be guessed from a title, post ID or provider label',()=>{
  for(const key of [claimed(1),claimed(2),claimed(3),claimed(4),h.events[0].post]){
    const s=joined(),text='↳ '+key+'\nhello';replaceBody(s,2,text);
    const v=s.read(),p=v.posts[0];
    const found=key===claimed(1);
    assert.equal(p.replyTo,found?h.events[0].post:null);
    assert.equal(p.reference,found?'linked':'missing');
    assert.equal(p.body,found?'hello':text);
    assert.notEqual(v.actions[0].network.networkPayer,v.actions[0].actorHolder);
  }
});

test('HTML and URLs remain inert, with no raw signature, third-party script or network grants',()=>{
  const s=state();
  const payload='</template><script>fetch("https://example.invalid")</script>\n[image:sha256:../etc]';
  replaceBody(s,1,payload);
  const page=render(s.read()).toString();
  assert(!page.includes(payload)&&!page.includes('example.invalid')&&!page.includes('unsafe-inline'));
  assert.match(page,/connect-src 'none'; img-src blob:; script-src 'sha256-/);
  const view=JSON.parse(Buffer.from(/<template id="view">([^<]+)<\/template>/.exec(page)[1],'base64'));
  assert.equal(view.posts[0].body,payload);assert.equal(view.posts[0].photo,null);
  assert(!/innerHTML|eval\(|localStorage|document.cookie|web3|WebSocket/.test(page));
});
