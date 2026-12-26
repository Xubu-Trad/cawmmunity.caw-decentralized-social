import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {practice} from './inclusion.mjs';
import {render} from './inclusion-view.mjs';
import {books} from './inclusion-rows.mjs';

const read=name=>readFileSync(new URL('./'+name,import.meta.url));
const client=practice(read),copy=x=>JSON.parse(JSON.stringify(x));
const see=(s,i=0,t=s.screen.clock)=>client.reconcile(s.record,s.held,t,s.record.instance,s.screen.checks[i].transaction);
const note=(s,at,what,service='replacement',idx=0)=>
  client.hear(s.record,s.held,at,s.screen.checks[idx].transaction,service,what);
function reopen(s){
  const {record,held}=copy(s);
  const fresh=client.inspect(record,held);
  assert.deepEqual(fresh.screen,s.screen);
  return fresh;
}

test('case and content are held apart from a replacement',()=>{
  for(const name of Object.keys(books)){
    assert.throws(()=>practice(n=>n===name?Buffer.concat([read(n),Buffer.from(' ')]):read(n)),/pin/);
    assert.throws(()=>practice(n=>n===name?Buffer.alloc(0):read(n)),/bytes/);
  }
  assert.equal(client.trials.length,58);
  assert.throws(()=>client.begin('latest'));
  const start=client.begin('wallet/20/original'),at=start.screen.clock;
  const pending=note(start,at,'hash','first');
  const x=pending.screen.checks[0].transaction;
  assert.throws(()=>client.hear(pending.record,pending.held,at,x,'local','hash'));
  assert.throws(()=>client.hear(pending.record,pending.held,at,x,'replacement','SETTLED'));
  assert.throws(()=>client.hear(pending.record,pending.held,at,'0x'+'4'.repeat(64),'replacement','hash'));
  assert.throws(()=>client.reconcile(pending.record,pending.held,at,'wallet/20/deadline',x));
  assert.throws(()=>client.reconcile(pending.record,pending.held,at,pending.record.instance,'0x00'));
  assert.throws(()=>client.inspect(start.record,pending.held),/stale/);
  assert.throws(()=>client.inspect(pending.record,start.held),/changed/);
  assert.throws(()=>client.inspect(pending.record,''));
  const latest=see(pending);
  assert.throws(()=>client.inspect(pending.record,latest.held));
  assert.throws(()=>client.inspect(latest.record,client.begin('wallet/17/original').held));
  assert.throws(()=>note(pending,at-1,'silence'));
  assert.throws(()=>see(client.begin('wallet/20/deadline')));
  for(const alter of [
    r=>r.events.reverse(),r=>r.events.pop(),r=>r.events[1].value='0'.repeat(64),
    r=>r.events[0].channel='local',r=>r.events[1].at++,r=>r.events[0].privateName='x',
    r=>r.instance='wallet/22/original',r=>r.review='0'.repeat(64),
    r=>r.events[0].transaction='0x00',r=>r.at--,r=>r.events=Array(33).fill(r.events[0])
  ]){
    const r=copy(latest.record);
    alter(r);
    assert.throws(()=>client.inspect(r,latest.held));
  }
  latest.screen.scope.terms.Text='changed copy';
  assert.notEqual(client.inspect(latest.record,latest.held).screen.scope.terms.Text,'changed copy');
});

test('56 interrupted cases including contract and delegated wallets with same hash at other clocks',()=>{
  const counts={external:0,contract:0,delegated:0};
  let paid=0,reverted=0,late=0;
  for(const id of client.trials.filter(id=>id.startsWith('wallet/'))){
    let first=client.begin(id);
    const {clock,scope}=first.screen,expiry=scope.terms.Deadline;
    counts[scope.kind]++;
    for(const answer of ['unavailable','refusal','timeout','silence','hash']){
      const after=reopen(note(reopen(note(first,clock,answer,'first')),expiry+2,'hash'));
      const a=after.screen;
      assert.equal(a.status,'UNKNOWN');
      assert(a.deadlineReached&&a.measuredPrefix===0);
      assert.equal(a.afterPrefix,null);
      assert.equal(a.chargedAtoms,null);
      assert.equal(a.measuredGasWei,null);
      assert.equal(a.checks[0].paidWei,null);
      assert(!a.signingEnabled&&!a.maySubmit&&!a.mayRetry);
    }
    const pending=note(first,expiry+2,'hash');
    const measured=see(reopen(pending));
    // Read the same evidence twice, with a late answer in between.
    const again=see(note(reopen(measured),expiry+3,'timeout'));
    const a=again.screen,item=a.checks[0];
    assert.equal(a.totalGasWei,measured.screen.totalGasWei);
    assert.equal(a.totalGasWei,item.paidWei);
    assert(BigInt(a.totalGasWei)>0n&&BigInt(a.totalGasWei)<=BigInt(item.capWei));
    assert(a.complete&&!a.finalityProved&&!a.mayRetry&&!a.maySubmit);
    if(item.includedAt>=expiry){
      late++;
      assert.equal(a.status,'LOCAL_REVERT');
    }
    if(a.status==='LOCAL_SETTLEMENT'){
      paid++;
      assert.equal(a.chargedAtoms,'5000000000000000000000');
      assert.equal(a.remainderAtoms,'1');
      assert.equal(BigInt(a.creditedAtoms[0])+BigInt(a.creditedAtoms[1])+1n,BigInt(a.chargedAtoms));
      assert.equal(BigInt(a.afterPrefix.Nonces[0]),BigInt(a.scope.existing.Nonces[0])+1n);
    }else{
      reverted++;
      assert.equal(a.status,'LOCAL_REVERT');
      assert.equal(a.chargedAtoms,'0');
      assert.deepEqual(a.afterPrefix,a.scope.existing);
    }
  }
  assert.deepEqual([paid,reverted,late],[12,44,28]);
  assert.deepEqual(counts,{external:16,contract:4,delegated:36});
});

test('a different native payer can pay for failure after the post has appeared',()=>{
  for(const first of ['relay','alternate']){
    const a=client.begin('race/'+first),t=a.screen.clock;
    const p=note(note(a,t,'silence','first'),t,'hash','replacement',1);
    const win=first==='relay'?0:1,lose=1-win;
    assert.notEqual(p.screen.checks[0].transaction,p.screen.checks[1].transaction);
    assert(p.screen.scope.quoted.recipients[0].alsoHoldsChargedName);
    const early=see(p,win),gap=see(p,lose);
    assert.equal(early.screen.status,'LOCAL_SETTLEMENT');
    assert.equal(early.screen.complete,false);
    assert.equal(early.screen.totalGasWei,null);
    assert.equal(early.screen.checks[lose].paidWei,null);
    assert.equal(gap.screen.status,'UNKNOWN');
    assert.equal(gap.screen.afterPrefix,null);
    assert.equal(gap.screen.measuredGasWei,'66078244502775');
    assert(gap.screen.missingEarlierRecord);
    const full=see(reopen(early),lose);
    const reverse=see(reopen(gap),win);
    assert.deepEqual(full.screen,reverse.screen);
    assert.equal(full.screen.totalGasWei,'255354993192600');
    assert.equal(full.screen.checks[lose].gas,57979);
    assert.equal(full.screen.checks[win].gas,166077);
    assert.equal(full.screen.measuredPrefix,2);
    assert.equal(full.screen.afterPrefix.Messages,'1');
    assert.equal(full.screen.chargedAtoms,'5000000000000000000000');
    assert.equal(full.screen.nativeAfterPrefix.length,2);
    assert.equal(see(full,lose).screen.totalGasWei,full.screen.totalGasWei);
    assert(!full.screen.approval&&!full.screen.signingEnabled&&!full.screen.mayRetry);
  }
});

test('all fixed examples disclose the deadline, payer, allocation and incomplete gate without active content',()=>{
  for(const id of client.trials){
    const s=client.begin(id).screen;
    const body=render(client,id);
    assert(body.startsWith('<!doctype html>')&&body.length<24000);
    assert(body.includes("default-src 'none'")&&body.includes("form-action 'none'"));
    assert(!/<(?:script|form|iframe|link|img|object)\b|\b(?:src|href|onclick)=/i.test(body));
    assert(body.includes('Still unknown')&&body.includes('36,800 recorded'));
    assert(body.includes('excluding, '+s.scope.terms.Deadline));
    assert(body.includes(s.scope.calldata)&&body.includes(s.scope.target));
    for(const p of s.checks)assert(body.includes(p.payer)&&body.includes(p.transaction)&&body.includes(p.capWei));
    for(const a of s.scope.existing.Owners)assert(body.includes(a));
  }
  assert.throws(()=>render(client,'<script>'));
});
