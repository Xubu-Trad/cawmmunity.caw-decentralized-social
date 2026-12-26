import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {compare,decodeInterruption} from './interruption.mjs';
import {receiptPage} from './interruption-page.mjs';

const read=n=>readFileSync(new URL('./'+n,import.meta.url));
const original=compare(read),log=original.expected;
const measured=compare(read,structuredClone(log));

test('exact terms survive restart, including the two distinct reviews for identical calldata',()=>{
  assert.equal(measured.summary.matchedRows,168);
  assert.equal(original.summary.matchedRows,0);
  assert.equal(measured.summary.release,false);
  const [a,b]=[22,23].map(id=>measured.rows.find(r=>r.index===id).review);
  assert.equal(a.scope.calldata,b.scope.calldata);
  assert.notEqual(a.transaction,b.transaction);
  assert.notEqual(a.review,b.review);
  for(const row of measured.rows){
    assert.equal(row.review.scope.chain,31337);
    assert.equal(row.maySubmit,false);
    assert.equal(row.withoutReceipt,'EXPIRED_STILL_UNKNOWN');
    if(row.receipt===null){
      assert.equal(row.impact,null);
      assert.equal(row.outcome,'UNKNOWN');
      continue;
    }
    const r=row.receipt;
    assert.equal(r.Attempt,row.review.transaction);
    assert.equal(r.Payer,row.review.primary.payer.toLowerCase());
    assert(BigInt(r.NativeWei)>0n);
    assert.equal(r.Duplicate,'REJECTED_OLD_NATIVE_NONCE');
    if(r.At>=row.review.scope.terms.Deadline){
      assert.equal(row.outcome,'REVERTED');
      const before=row.review.scope.existing;
      // The report serializes canonical lowercase bytes. The pinned review
      // shows checksum case. Compare the same 20 bytes for all three names.
      assert(r.After.Owners.every(x=>/^0x[0-9a-f]{40}$/.test(x)));
      assert.deepEqual(r.After,{...before,Owners:before.Owners.map(x=>x.toLowerCase())});
    }
  }
});

test('a claim of no charge, one additional delivery or one different recipient invalidates the entire report',()=>{
  const edits=[
    a=>a.pop(),a=>a.reverse(),a=>a.push(a[0]),a=>a[0].Trial=a[1].Trial,a=>a[1].Trial=null,
    a=>a[2].Forwarded=1,a=>a[1].Index++,a=>a[1].Review=a[13].Review,
    a=>a[1].Trial.Payer=a[1].Trial.After.Owners[1].slice(0,18),
    a=>a[1].Trial.After.Credits[1]='0',a=>a[1].Trial.At++,a=>a[1].Trial.NativeWei='0',
    a=>a[1].Trial.Duplicate='ACCEPTED',a=>a[1].Trial.ID3='oops',
    a=>a[2].Trial.After.Stakes.reverse(),a=>a[2].Trial.After.Nonces[0]='55',
    a=>a[3].Trial.Outcome='SETTLED',a=>a[4].Trial.After.Owners.reverse(),
    a=>a[4].Trial.Charge='1',a=>a[1].Trial.Dust='91',a=>a[2].Trial.Attempt=a[13].Trial.Attempt,
    a=>a[1].secret='hidden',a=>a[167].First='unsupported'];
  for(const edit of edits){
    const rows=structuredClone(log);edit(rows);
    assert.throws(()=>compare(read,rows));
  }
});

test('refuse truncated logs, repeated fields, two reports or oversized input',()=>{
  const line='INTERRUPT '+JSON.stringify(log);
  assert.deepEqual(decodeInterruption(Buffer.from('header\n'+line+'\nPASS\n')),log);
  for(const s of ['',line.slice(0,-1),line+'\n'+line,line.replace('{"Index":','{"Index":0,"Index":'),
    line.replace('"Forwarded":','"Forwarded": '),line+'x'.repeat(262144)])
    assert.throws(()=>decodeInterruption(Buffer.from(s)));
});

test('a static receipt keeps expiry and actual outcomes separate in every wallet trial',()=>{
  const attempts=new Set(measured.rows.map(x=>x.index));
  assert.equal(attempts.size,14);
  for(const index of attempts)for(const first of ['go','node']){
    const page=receiptPage(measured,String(index),first);
    assert.equal((page.match(/data-case="/g)||[]).length,6);
    assert.equal((page.match(/No receipt to compare/g)||[]).length,2);
    assert.equal((page.match(/Rejected at nonce/g)||[]).length,4);
    assert(!/<script|<iframe|<form|<a |unsafe-|undefined|NaN|<input|<img/i.test(page));
    assert.match(page,/default-src 'none'/);
    const style=/<style>([^<]+)<\/style>/.exec(page)[1];
    const pin=createHash('sha256').update(style).digest('base64');
    assert(page.includes("'sha256-"+pin+"'"));
    assert.match(page,/One historical gas input remains unresolved/);
  }
  assert.throws(()=>receiptPage(measured,'00','node'));
  assert.throws(()=>receiptPage(measured,'22','<script>'));
  const sample=receiptPage(original,'22','node');
  assert.match(sample,/Examples from earlier readings/);
  assert.match(sample,/5000/);
  assert.match(sample,/1666\.666666666666666666/);
  assert.match(sample,/3333\.333333333333333333/);
});
