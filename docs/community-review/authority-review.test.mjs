import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {applyAction,canonicalExport} from '../../public/model.mjs';
import {inspect} from './compare-authority.mjs';
import {records,readiness,notice,mailbox,begin,request,factors,change,trace,reopen,explore} from './authority-review.mjs';

const {books,writer,charges,away,returned}=records();
const before=books[2],basis=begin(before);
const act=(s,action)=>change(s,request(s,action));
const reserved=act(basis,'prepare'),settle=request(reserved,'settle');
const sha=x=>createHash('sha256').update(x).digest('hex');

test('the demo changes control twice but retains the original writer and payees at payment',()=>{
  assert.deepEqual(writer,['mist','device-mist',0]);
  assert.deepEqual([away,returned],['STALE_CONTROLLER','STALE_EPOCH']);
  assert.deepEqual(books.map(x=>BigInt(x.accounts.mist.balance)/10n**18n),
    [100000n,95000n,96700n,96700n,99200n,99200n,99200n]);
  assert.deepEqual(charges[1].recipients[0].atPayment,writer);
  assert.deepEqual(charges[3].recipients[0].atPayment,['mist','device-jade',1]);
  assert.equal(charges[3].recipients[0].amount,'2000'+'0'.repeat(18));
  assert.equal(books[5].accounts.mist.controller,writer[1]);
  assert.equal(books[5].accounts.mist.epoch,2);
  assert.equal(books[6].posts.length,1);
  const copy=canonicalExport(before);
  for(const kind of ['migrate','settle','whisper','unlock']){
    assert.throws(()=>applyAction(before,{kind}),/Unknown simulated action/);
    assert.equal(canonicalExport(before),copy);
  }
});

test('both correspondents, each change of owner, a return and a new device',()=>{
  const first=notice(before,true,true);
  const ask=(n,reader,cue=first,flags={})=>mailbox(books[n],before,cue,reader,{...readiness(),...flags});
  assert(ask(2,writer).reuseConversation);
  for(const who of [writer,first.pair[1]]){
    for(const [a,b] of [[true,false],[false,true],[false,false]])
      assert.equal(ask(2,who,notice(before,a,b)).result,'NO_BILATERAL_NOTICE');
    for(const bad of [{scope:'spend'},{price:'1'},{pair:first.pair.toReversed()},{admin:true}])
      assert.equal(ask(2,who,{...first,...bad}).result,'NO_BILATERAL_NOTICE');
  }
  for(const n of [3,4,5,6]){
    const current=notice(books[n],true).pair[0];
    for(const who of [writer,['mist','website',2],['mist','operator',1],['reed','device-reed',0]])
      assert.equal(ask(n,who).result,'WRONG_PERIOD_OR_READER');
    const r=ask(n,current);
    assert.equal(r.result,'INHERITANCE_MODEL_ONLY');
    assert(!r.reuseConversation&&!r.accessGranted&&!r.liveMessaging&&!r.publicWhispersPrivate&&!r.oldCopiesRevocable);
    for(const k of Object.keys(readiness()))
      assert.equal(ask(n,current,first,{[k]:false}).result,'MISSING_EVIDENCE');
    assert.throws(()=>ask(n,current,first,{operatorOverride:true}));
  }
  assert.equal(ask(6,first.pair[1]).result,'WRONG_PERIOD_OR_READER');
  assert.equal(ask(6,notice(books[6],true).pair[1]).result,'INHERITANCE_MODEL_ONLY');
  assert.throws(()=>mailbox(before,books[4],first,writer,readiness()),/UNRELATED_HISTORY/);
  assert.throws(()=>notice(before,'yes'));
});

test('one right is live across competing settlement, cancellation, withdrawal and transfer orders',()=>{
  const paid=change(reserved,settle);
  assert.deepEqual([paid.active,paid.source,paid.next,paid.removed],[2,'0',basis.initial,'0']);
  for(const action of ['prepare','settle','cancel','withdraw','transfer'])
    assert.throws(()=>act(paid,action),/SOURCE_RETIRED/);
  for(const action of ['cancel','withdraw','transfer']){
    const changed=act(reserved,action);
    assert.equal(changed.prepared,null);
    assert.throws(()=>change(changed,settle),/NEW_REVIEW/);
    assert.throws(()=>act(changed,'settle'),/NO_PREPARATION/);
  }
  const withdrawn=act(reserved,'withdraw');
  assert.equal(withdrawn.removed,basis.initial);
  assert.throws(()=>act(withdrawn,'prepare'));
  assert.throws(()=>act(withdrawn,'withdraw'));
  assert.throws(()=>act(reserved,'prepare'));
  const moved=act(reserved,'transfer');
  assert.equal(moved.controller,books[3].accounts.mist.controller);
  assert.equal(moved.source,books[3].accounts.mist.balance);
  assert.equal(moved.epoch,books[3].accounts.mist.epoch);
  assert.throws(()=>change(act(moved,'prepare'),settle));
  assert.throws(()=>change(act(begin(books[5]),'prepare'),settle));
  assert.throws(()=>change(act(act(reserved,'cancel'),'prepare'),settle));
  assert.throws(()=>request({...reserved,next:basis.source},'withdraw'),/EXCLUSIVITY/);
  assert.throws(()=>request({...paid,source:'1'},'transfer'),/EXCLUSIVITY/);
  assert.deepEqual(explore(basis),{attempts:160,applied:45,refused:115,settlements:6,withdrawals:15,transfers:9});
  assert.throws(()=>explore(basis,6));
});

test('an absent assumption produces no conclusion, including when one party wants to override it',()=>{
  const held=JSON.stringify(reserved);
  for(const key of Object.keys(factors())){
    for(const state of [false,'unknown',1])
      assert.throws(()=>change(reserved,settle,44,{...factors(),[key]:state}),/UNRESOLVED/);
    const short=factors();delete short[key];
    assert.throws(()=>change(reserved,settle,43,short),/FIELDS/);
  }
  assert.throws(()=>change(reserved,settle,44,{...factors(),override:true}),/FIELDS/);
  for(const [k,v] of Object.entries(settle)){
    const modified=typeof v==='string'?v+'x':v+1;
    assert.throws(()=>change(reserved,{...settle,[k]:modified}));
    const old={...settle};delete old[k];
    assert.throws(()=>change(reserved,old));
  }
  assert.throws(()=>change(reserved,{...settle,proxy:'other'}));
  for(const moment of [19,51,32.5])assert.throws(()=>change(reserved,settle,moment));
  for(const moment of [20,50])assert.equal(change(reserved,settle,moment).active,2);
  assert.equal(held,JSON.stringify(reserved));
});

test('account claims are rebuilt from one complete branch, never added across observations',()=>{
  const a=trace(basis,['prepare','settle']),b=trace(basis,['prepare','transfer']);
  const first=reopen(basis,a.raw,a.tip,a.tip),other=reopen(basis,b.raw,b.tip,b.tip);
  assert.equal(first.next,basis.initial);assert.equal(other.next,'0');
  assert.equal(other.source,basis.initial);
  for(const [x,y] of [[a,b],[b,a]]){
    assert.throws(()=>reopen(basis,x.raw,x.tip,y.tip),/TIP_CONFLICT/);
    assert.throws(()=>reopen(basis,y.raw,x.tip,x.tip),/TIP_CONFLICT/);
    assert.throws(()=>reopen(begin(books[4]),x.raw,x.tip,x.tip));
  }
  for(const fn of [v=>v.events.reverse(),v=>v.events.pop(),v=>v.events.push(v.events[1]),
      v=>v.end.source=basis.source,v=>v.events[0].chain='another',v=>v.start.epoch++,
      v=>v.extra=true,v=>v.events[1].target='replacement',v=>v.events=Array(9).fill(v.events[0])]){
    const obj=JSON.parse(a.raw);fn(obj);
    const raw=JSON.stringify(obj),pin=sha(raw);assert.throws(()=>reopen(basis,raw,pin,pin));
  }
  const result=inspect();
  assert.deepEqual(result.questions,['10','11','13']);
  assert.equal(result.hypothetical.unsafeCopyPlusOriginal,'193400'+'0'.repeat(18));
  assert(!result.authorityAuthenticated&&!result.proofChecked&&!result.liveMessaging&&
    !result.signingEnabled&&!result.releaseAuthorized&&!result.executableMigration&&!result.independentCustody);
});
