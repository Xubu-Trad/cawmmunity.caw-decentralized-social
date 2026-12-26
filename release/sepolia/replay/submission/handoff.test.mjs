import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evidence} from './inclusion-rows.mjs';
import {handoff} from './handoff.mjs';
import {variants} from './handoff-view.mjs';

const read=f=>readFileSync(new URL('./'+f,import.meta.url));
const app=handoff(read),cases=evidence(read);
const save=x=>JSON.parse(JSON.stringify(x));
const restart=(r,now)=>app.inspect(save(r.record),r.held,now);
const select=(branch,i=0)=>cases.get(branch).scope.payers[i].transaction;
const alternatives=['refusal','silence','unavailable','timeout','hash'];
function blocked(s){
  for(const k of ['authorityRechecked','maySign','mayResend','mayConnectWallet','maySubmit',
    'signingEnabled','approval','finalityProved','independentCustody','publicFunds','entireHistoryKnown']){
    assert.equal(s[k],false,k);
  }
  assert.equal(s.recheckOnly,true);
}
function pending(s){
  blocked(s);
  assert.equal(s.status,'UNKNOWN');
  assert.equal(s.totalGasWei,null);
  assert.equal(s.chargedAtoms,null);
  assert.equal(s.afterPrefix,null);
  assert.equal(s.measuredPrefix,0);
  assert.equal(s.complete,false);
  for(const k of ['trial','observation','policy','duplicate'])assert(!(k in s));
}
test('an unanswered request never has to choose a future outcome to change service',()=>{
  assert.equal(app.transactions.length,16);
  const counts={};
  for(const [branch,item] of cases){
    if(!branch.startsWith('wallet/'))continue;
    const tx=select(branch),q=app.review(tx),late=q.scope.terms.Deadline+7;
    for(const reply of alternatives){
      let r=app.start(tx);
      pending(r.screen);
      r=app.query(r,q,q.earliest,'first',reply);
      r=app.query(restart(r,q.earliest),save(q),q.earliest,'other','hash');
      r=restart(r,late);
      assert.equal(r.screen.label,'EXPIRED_STILL_UNKNOWN');
      assert.equal(r.screen.service,'other');
      assert.equal(r.screen.reply,'hash');
      assert.equal(r.screen.selected.transaction,tx);
      assert(r.record.events.every(e=>e.tx===tx));
      pending(r.screen);
      const done=app.reopen(r,late,branch,0);
      const s=restart(done,late).screen,m=item.rows[0];
      blocked(s);
      assert.equal(s.label,'CHECKED_LOCALLY');
      assert.equal(s.selected.transaction,tx);
      assert.equal(s.selected.includedAt,m.at);
      assert.equal(s.selected.outcome,m.outcome);
      assert.equal(s.selected.gas,m.gas);
      assert.equal(s.totalGasWei,m.paidWei);
      assert.equal(s.chargedAtoms,m.chargeAtoms);
      assert.deepEqual(s.afterPrefix,m.after);
      assert.deepEqual(s.nativeAfterPrefix,m.nativeAfter);
      if(m.at>=q.scope.terms.Deadline)assert.equal(s.status,'LOCAL_REVERT');
      const replay=app.reopen(done,late,branch,0);
      assert.deepEqual(replay.screen,s);
      counts[s.status]=(counts[s.status]||0)+1;
    }
  }
  assert.deepEqual(counts,{LOCAL_SETTLEMENT:60,LOCAL_REVERT:220});
});
test('both gas payers, both winner orders and both receipt arrival orders',()=>{
  for(const branch of ['race/relay','race/alternate']){
    const rows=cases.get(branch).rows;
    for(const i of [0,1]){
      const tx=select(branch,i),q=app.review(tx);
      const pendingAt=app.query(app.start(tx),q,q.earliest,'first','timeout');
      const old=app.query(pendingAt,q,q.earliest,'other','hash');
      pending(old.screen);
      const t=q.scope.terms.Deadline+9;
      const late=app.reopen(restart(old,t),t,branch,1);
      pending(late.screen);
      assert.equal(late.screen.label,'EARLIER_RECEIPT_NEEDED');
      const first=app.reopen(old,q.earliest,branch,0);
      assert.equal(first.screen.label,'OTHER_COST_UNKNOWN');
      assert.equal(first.screen.totalGasWei,null);
      assert.deepEqual(first.screen.afterPrefix,rows[0].after);
      const a=app.reopen(restart(late,t),t,branch,0);
      const b=app.reopen(restart(first,t),t,branch,1);
      const s=a.screen;
      blocked(s);
      assert.deepEqual(s,b.screen);
      assert.equal(s.label,'CHECKED_LOCALLY');
      assert.equal(s.selected.outcome,tx===rows[0].transaction?'SETTLED':'REVERTED');
      assert.equal(s.chargedAtoms,'5000000000000000000000');
      assert.equal(s.totalGasWei,'255354993192600');
      assert.deepEqual(s.afterPrefix,rows[1].after);
      assert.deepEqual(s.nativeAfterPrefix,rows[1].nativeAfter);
      const forbidden=branch==='race/relay'?'race/alternate':'race/relay';
      for(const k of [0,1])assert.throws(()=>app.reopen(late,t,forbidden,k),/inconsistent/);
    }
  }
});
test('same text and calldata, different transaction and outcome',()=>{
  const a='wallet/22/original',b='wallet/23/original';
  const x=app.review(select(a)),y=app.review(select(b));
  assert.equal(x.scope.calldata,y.scope.calldata);
  assert.equal(x.scope.terms.Text,y.scope.terms.Text);
  assert.notEqual(x.transaction,y.transaction);
  assert.notEqual(x.review,y.review);
  for(const [r,allowed,forbidden,outcome] of [[x,a,b,'SETTLED'],[y,b,a,'REVERTED']]){
    const t=r.scope.terms.Deadline+1;
    const p=app.start(r.transaction);
    const s=app.reopen(p,t,allowed,0);
    assert.equal(s.screen.selected.outcome,outcome);
    assert.throws(()=>app.reopen(p,t,forbidden,0),/inconsistent/);
    assert.throws(()=>app.reopen(s,t,allowed.replace('original','deadline'),0),/inconsistent/);
    assert.throws(()=>app.reopen(p,r.earliest,allowed.replace('original','deadline'),0),/inconsistent/);
  }
});
test('reject substituted disclosure, payment route, history and clock',()=>{
  const branch='race/relay',tx=select(branch),q=app.review(tx),t=q.earliest;
  const clean=app.start(tx);
  const r=app.query(clean,q,t,'first','refusal');
  for(const change of [
    x=>x.transaction=select(branch,1),x=>x.primary=x.standby[0],x=>x.standby=[],
    x=>x.primary.capWei='0',x=>x.primary.payer='other',x=>x.primary.nativeNonce='77',
    x=>x.scope.target='wrong',x=>x.scope.calldata='wrong',x=>x.scope.chain=1,
    x=>x.scope.scope='all actions',x=>x.scope.terms.Action='transfer',x=>x.scope.terms.Text+=' ',
    x=>x.scope.terms.OwnerEpoch='9',x=>x.scope.terms.ActionNonce='2',x=>x.scope.terms.Deadline++,
    x=>x.scope.terms.ValidAfter++,x=>x.scope.terms.PoolCommitment='stale',x=>x.scope.quoted.atoms='1',
    x=>x.scope.quoted.recipients[1].holder='other',x=>x.scope.quoted.recipients[0].atoms='0',
    x=>x.scope.quoted.dust='0',x=>x.scope.quoted.fromId=3,x=>x.scope.archive='other'
  ]){
    const altered=save(q);change(altered);
    assert.throws(()=>app.query(r,altered,t,'other','hash'),/fresh review/);
  }
  assert.throws(()=>app.query(clean,q,t,'other','hash'),/route order/);
  assert.throws(()=>app.query(r,q,t,'held','hash'),/cannot submit/);
  assert.throws(()=>app.query(r,q,t,'other','SETTLED'),/service request/);
  const other=app.query(r,q,t,'other','timeout');
  assert.throws(()=>app.query(other,q,t,'first','hash'),/route order/);
  const later=restart(other,t+20);
  assert.notEqual(later.held,other.held);
  assert.throws(()=>restart(later,t+19),/clock/);
  assert.throws(()=>app.reopen(later,t+19,branch,0),/clock/);
  assert.throws(()=>app.inspect(other.record,later.held,t+22),/replaced/);
  assert.throws(()=>app.inspect({...other.record,fake:true},other.held,t),/fields/);
  assert.throws(()=>app.reopen(later,t+25,branch,2),/row/);
  const log=save(later.record);log.events[1].result='hash';
  assert.throws(()=>app.inspect(log,later.held,t+30),/replaced/);
  assert.deepEqual(q,app.review(tx));
});
test('offline pages present alternatives under one charge review, without execution',()=>{
  const pages=variants(read);
  assert.equal(pages.names.length,16);
  for(const name of pages.names){
    const out=pages.show(name);
    assert(out.length<160000);
    assert(!/<(script|form|iframe|object|embed|svg|a)\b|\son\w+=|\s(?:href|src)=/i.test(out));
    assert(out.includes("default-src 'none'")&&out.includes("style-src 'sha256-"));
    assert(out.includes('Exact transaction')&&out.includes('Selected payer result'));
    assert(!/undefined|NaN/.test(out));
    assert.equal(out.split('class="case"').length-1,name.startsWith('race')?2:4);
    assert(out.includes('Deadline passed')&&out.includes('No signatures'));
  }
  assert.throws(()=>pages.show('../foo'),/unknown/);
});
