import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exercise,decodeRecord,encodeRecord,command} from './paired-reviews.mjs';
import {pairedPage} from './paired-page.mjs';
import {evidence} from './inclusion-rows.mjs';
import {index} from './wallet-pipe.mjs';

const read=k=>readFileSync(new URL('./'+k,import.meta.url));
const {sample,compare}=exercise(read);
const saved=evidence(read);
const original=sample('race/relay',0,'first','timeout',null);
const check=(a,b)=>compare(a,b,a.review,Math.max(a.now,b.now));
const reopen=({record,held})=>({held,record:decodeRecord(encodeRecord(record))});

test('failure then an identifier, lost process, copied files and expiry never charge the post',()=>{
  for(const label of ['unavailable','refusal','timeout','silence']){
    const a=sample('race/relay',0,'first',label,null);
    const b=sample('race/alternate',0,'other',label,null);
    const result=compare(reopen(a),reopen(b),a.review,a.now);
    const s=result.screen;
    assert.equal(result.decision,'NO_RECEIPT');
    assert.equal(result.inputs[0].result,label);
    assert.equal(result.inputs[1].result,'hash');
    assert.equal(s.status,'UNKNOWN');
    assert.equal(s.label,'EXPIRED_STILL_UNKNOWN');
    for(const k of ['totalGasWei','measuredGasWei','afterPrefix','chargedAtoms','nativeAfterPrefix'])
      assert.equal(s[k],null);
    assert(!s.maySubmit&&!s.mayRetry&&!s.mayConnectWallet&&!s.maySign&&!s.mayResend);
    assert(!result.publicFunds&&!result.maySend&&!result.independentSourcesEstablished);
    const dup=check(b,b);
    assert(dup.duplicateCopy&&dup.decision==='NO_RECEIPT');
    assert.match(pairedPage(dup),/repeat adds no evidence/i);
  }
});

test('two payer orders and both review choices resolve one post and two separate gas charges',()=>{
  for(const branch of ['race/relay','race/alternate'])for(const payer of [0,1]){
    const {rows}=saved.get(branch);
    const first=sample(branch,payer,'first','refusal',0);
    const second=sample(branch,payer,'other','refusal',1);
    const late=check(second,second),early=check(first,first);
    assert.equal(late.decision,'MISSING_EARLIER_RECEIPT');
    assert.equal(late.screen.measuredGasWei,'66078244502775');
    assert.equal(late.screen.afterPrefix,null);
    assert.equal(late.screen.chargedAtoms,null);
    assert.equal(early.decision,'MISSING_OTHER_COST');
    assert.equal(early.screen.totalGasWei,null);
    assert.equal(early.screen.measuredGasWei,'189276748689825');
    const r=compare(reopen(first),reopen(second),first.review,first.now);
    const s=r.screen;
    assert.deepEqual(s,check(second,first).screen);
    assert.equal(r.decision,'COMPLETE_LOCAL_RECORD');
    assert.equal(s.totalGasWei,'255354993192600');
    assert.equal(s.afterPrefix.Messages,'1');
    assert.equal(s.chargedAtoms,'5000000000000000000000');
    assert.deepEqual(s.creditedAtoms,['1666666666666666666666','3333333333333333333333']);
    assert.equal(s.remainderAtoms,'1');
    assert.equal(s.selected.outcome,r.review.transaction===rows[0].transaction?'SETTLED':'REVERTED');
    assert.deepEqual(s.afterPrefix,rows[1].after);
    assert.deepEqual(s.nativeAfterPrefix,rows[1].nativeAfter);
    assert.equal(s.checks.filter(p=>p.outcome==='SETTLED').length,1);
    assert.equal(s.checks.filter(p=>p.outcome==='REVERTED').length,1);
    const page=pairedPage(r);
    assert.ok(page.includes('default-src \'none\''));
    assert.doesNotMatch(page,/<script|<form|https?:|\bonclick=/i);
    for(const v of [r.review.transaction,r.review.scope.terms.Text,r.review.scope.scope,
      r.review.scope.terms.Deadline,'255354993192600','Status only',...s.afterPrefix.Owners,
      ...s.checks.flatMap(p=>[p.transaction,p.payer,p.paidWei,p.capWei])])assert(page.includes(String(v)));
    assert.deepEqual(first.record,decodeRecord(encodeRecord(first.record)));
  }
});

test('a receipt from a different history cannot choose a winning payer or move an activity across expiry',()=>{
  const ids=new Set();
  for(const l of [0,1])for(const r of [0,1]){
    const a=sample('race/relay',0,'first','refusal',l);
    const b=sample('race/alternate',0,'other','refusal',r);
    const bad=check(a,b);
    assert.equal(bad.decision,'CONFLICT');
    assert.equal(bad.screen,null);
    assert.match(pairedPage(bad),/No balance or receipt has been chosen/);
    assert.doesNotMatch(pairedPage(bad),/Credit after|Total gas paid|Posted locally/);
    assert.equal(check(b,a).decision,'CONFLICT');
  }
  let settled=0,reverted=0;
  for(const entry of index(read('wallet-pipes.json'))){
    const path='wallet/'+entry.index+'/';
    const first=sample(path+'original',0,'first','timeout',0);
    const late=sample(path+'deadline',0,'other','timeout',0);
    const other=sample(path+'original',0,'other','timeout',null);
    const {screen:s,review:q}=check(first,other);
    assert.equal(q.review,entry.review);
    ids.add(entry.review);
    const effect=saved.get(path+'original').rows[0];
    assert.deepEqual(s.afterPrefix,effect.after);
    assert.equal(s.totalGasWei,effect.paidWei);
    assert.equal(s.selected.outcome,effect.outcome);
    if(effect.outcome==='SETTLED')settled++;
    else reverted++;
    assert.equal(check(late,other).screen.status,'LOCAL_REVERT');
    assert.equal(check(first,late).decision,'CONFLICT');
    assert.equal(check(late,first).screen,null);
  }
  assert.deepEqual([ids.size,settled,reverted],[14,6,8]);
});

test('changed review, payer, prior log, clock, duplicate JSON property or unbounded file stops',()=>{
  const a=original,b=sample('race/relay',0,'other','silence',0);
  const other=sample('race/relay',1,'other','silence',0);
  assert.throws(()=>check(a,other));
  assert.throws(()=>compare(a,b,'0'.repeat(64),a.now));
  assert.throws(()=>compare(a,b,a.review,b.record.through-1));
  for(const edit of [x=>x.events.pop(),x=>x.events.reverse(),x=>x.events[0].result='hash',
    x=>x.maySign=true,x=>x.review='1'.repeat(64),x=>x.events[1].tx=other.record.transaction]){
    const bad=reopen(b);
    edit(bad.record);
    assert.throws(()=>check(a,bad));
  }
  assert.throws(()=>check(a,{...b,held:a.held}));
  for(const raw of ['{"a":1,"a":1}\n','[]','[NaN]\n','null'.repeat(5000),'{"x": 1}\n'])
    assert.throws(()=>decodeRecord(Buffer.from(raw)));
  assert.throws(()=>decodeRecord(Buffer.from([0xff,10])));
});

test('portable files use only a retained review, both separate heads and later check time',()=>{
  const pair=['0','1'].map((p,i)=>{
    const args=['sample','race/alternate','0',i?'other':'first','refusal',p];
    const {output,controls,code}=command(args,read);
    assert.equal(code,0);
    return {data:output,...JSON.parse(controls)};
  });
  const [a,b]=pair,open=k=>decodeRecord(pair[Number(k)].data);
  const args=[a.review,String(a.now),'0',a.held,'1',b.held];
  const result=command(['check',...args],read,open);
  assert.equal(result.code,0);
  assert.equal(JSON.parse(result.output).screen.totalGasWei,'255354993192600');
  assert.equal(command(['check',...args.slice(0,4),'0',a.held],read,open).code,3);
  assert.match(command(['page',...args],read,open).output,/Both records checked/);
  assert.throws(()=>command(['send',...args],read,open));
  assert.throws(()=>command(['page',...args.with(3,b.held)],read,open));
  assert.throws(()=>command(['sample','race/alternate','0','other','unavailable','previous'],read));
});
