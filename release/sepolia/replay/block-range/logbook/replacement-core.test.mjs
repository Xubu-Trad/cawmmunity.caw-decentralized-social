import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './splice-fixture.mjs';
import {rebuild,bytes,encode} from './range-reader.mjs';
import {attend,reopen,context,stage,recordPin,answer,reveal} from './range-pair.mjs';
import {issue,corroborate,checkSources,restoredJournal} from './replacement-core.mjs';
import {render} from './reading.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {later}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

const stamp=n=>n.toString(16).padStart(64,'0');
const copy=x=>structuredClone(x);
const loadNew=()=>rebuild(later.held.map(x=>Buffer.from(x)),later.settings,later.round,later.reference);
function priorTrial(){
  const log=[],pins=[];
  const x={mode:'practice',revision:'1'.repeat(40),height:12,
    round:later.round,reference:later.reference,pins};
  const plan=context(x.mode,x.revision,x.height,x.round,x.reference);
  const inputs=['a','b'].map((n,i)=>[plan,n,bytes(later.seal),stamp(51+i),stamp(61+i)]);
  const ready=inputs.map((v,i)=>reopen(...v,stamp(71+i),x.mode));
  const append=data=>{
    const r=stage(log,plan,1800000000000+1000*log.length,25,data);
    log.push(r);pins.push(recordPin(r));
  };
  append(inputs.map(v=>attend(...v)));
  append(ready);
  append(stamp(90));
  append(stamp(91));
  const outcomes=ready.map((card,i)=>{
    const recovery=loadNew();
    return answer(log,card,recovery.book,recovery.byName('mist'),stamp(100+i));
  });
  append(outcomes.map(r=>r.held));
  const openings=outcomes.map((r,i)=>reveal(log,ready[i],r));
  append(openings);
  const frozen=log.slice(0,5);
  const expected={witness:issue(x,log),a:corroborate(x,openings[0],'a',frozen),
    b:corroborate(x,openings[1],'b',frozen)};
  return {x,log,expected,frozen,openings};
}
const restore=(x,expected,book,local)=>restoredJournal(x,expected,book,local,later.settings.binding);
test('a fresh replacement has no station, previous answer or log and reads the exact earlier comparison',()=>{
  const {x,expected}=priorTrial();
  checkSources(x,expected);
  const recovery=loadNew(),local=loadNew().byName('mist');
  assert.equal(bytes(encode(recovery.receipt)),bytes(later.seal));
  const j=restore(x,expected,recovery.book,local);
  assert.equal(j.reopenedComparison,true);assert.equal(j.reopenedPractice,true);
  assert.equal(j.blocks,12);assert.equal(j.receipts,17);
  const p=j.posts[0],a=j.actions.find(v=>v.kind==='like');
  assert.equal(p.originalWriter,a.recipientAtAction);
  assert.notEqual(p.originalWriter,p.currentHolder);
  assert.notEqual(a.actorHolder,a.recipientAtAction);
  assert.equal(p.currentHolder,j.owner);assert.equal(a.recipientNow,j.owner);
  assert.equal(j.changes[0].to,j.owner);
  assert([j.credit,j.stake,j.pending,j.direct,j.rewards].every(v=>BigInt(v)>0n));
  const raw=render(j).toString('utf8');
  assert(raw.includes('Matches both recorded answers.')&&raw.includes('保存された双方'));
  for(const pin of [...x.pins,...Object.values(expected)])assert(!raw.includes(pin));
  assert(!JSON.stringify(j).includes('mask'));
});
test('missing or moved prior stage, foreign opening or conflicting holder stops the private issue',()=>{
  const {x,log,frozen,openings}=priorTrial();
  for(let i=0;i<6;i++){
    const other=copy(x);other.pins[i]=stamp(101+i);
    assert.throws(()=>issue(other,log));
    const rows=copy(log);rows[i].at++;
    assert.throws(()=>issue(x,rows));
    assert.throws(()=>issue(x,log.slice(0,i)));
  }
  for(const field of ['mask','type','who']){
    const altered=copy(openings[0]);altered[field]=stamp(400);
    assert.throws(()=>corroborate(x,altered,'a',frozen));
  }
  for(const item of ['book','account','activity']){
    const altered=copy(openings[1]);altered.result[item]=stamp(500);
    assert.throws(()=>corroborate(x,altered,'b',frozen));
  }
  assert.throws(()=>corroborate(x,openings[0],'b',frozen));
  assert.throws(()=>corroborate(x,openings[0],'a',log));
  assert.throws(()=>corroborate(x,openings[0],'a',frozen.slice(0,4)));
});
test('do not replace a missing holder, history, payment role or different selected name with the closest result',()=>{
  const {x,expected}=priorTrial(),r=loadNew(),one=r.byName('mist');
  const read=(p={},check=expected,book=r.book,sel=one)=>restore({...x,...p},check,book,sel);
  for(const key of ['witness','a','b']){
    const missing={...expected};delete missing[key];
    assert.throws(()=>read({},missing));
    assert.throws(()=>read({},{...expected,[key]:stamp(401)}));
  }
  assert.throws(()=>read({},{...expected,a:expected.witness}));
  assert.throws(()=>read({},{...expected,a:expected.b,b:expected.a}));
  for(const change of [{revision:'a'.repeat(40)},{height:11},{round:stamp(812)},
    {mode:'linked-practice'},{mode:'reopened'},{mode:'two-practice'},{reference:stamp(814)}])
    assert.throws(()=>read(change));
  for(let i=0;i<6;i++)assert.throws(()=>read({pins:x.pins.with(i,stamp(101+i))}));
  assert.throws(()=>read({pins:x.pins.slice(0,5)}));
  assert.throws(()=>read({},expected,r.book,r.byName('fern')));
  for(const change of [
    (b,s)=>s.account.owner=s.changes[0].from,(b,s)=>s.activity.incoming.pop(),
    (b,s)=>s.account.posts[0].Writer=s.account.owner,(b,s)=>s.account.Credit='0',
    b=>b.accounts.pop(),b=>b.events.pop(),b=>b.events.find(v=>v.kind==='like').recipientHolder=b.changes[0].to,
    b=>b.changes[0].pending='0',b=>b.changes[0].funded=false,
    b=>b.report.completeReceiptHistoryCompared=false,b=>b.report.terminalValuesCompared=false
  ]){
    const book=copy(r.book),sel=copy(one);
    change(book,sel);assert.throws(()=>read({},expected,book,sel));
  }
});
