import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compare,referencePath} from './compare.mjs';

const original=readFileSync(referencePath);
const second=readFileSync(new URL('./second.json',import.meta.url));
const first=readFileSync(new URL('./branch.json',import.meta.url));
const encoded=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');

test('report comparison binds the transport, full proof and explicitly requested payload scope',()=>{
  const baseline=compare(original,second,'compact','witnesses');
  assert.equal(baseline.identicalBytes,true);
  assert.equal(baseline.executionPerformed,false);
  assert.equal(baseline.releaseAuthorized,false);
  assert.throws(()=>compare(original,second,'compact','envelopes'));
  assert.throws(()=>compare(original,second,'batch','witnesses'));
  assert.throws(()=>compare(original,first,'compact','witnesses'));
  assert.throws(()=>compare(original,second,'unknown','witnesses'));
  const batch=JSON.parse(original);
  batch.replay.source='fixed witness archive and pinned historical child';
  batch.replay.separatePayloadCompared=true;
  batch.checked.proofSha256=createHash('sha256').update(first).digest('hex');
  assert.equal(compare(encoded(batch),first,'batch','envelopes').identicalBytes,false);
  const wrong=JSON.parse(first);
  wrong.storageProof[0].value='0x0';
  const proof=Buffer.from(JSON.stringify(wrong)+'\n');
  batch.checked.proofSha256=createHash('sha256').update(proof).digest('hex');
  assert.throws(()=>compare(encoded(batch),proof,'batch','envelopes'),/different history proof/);
});

test('a matching total does not excuse differing receipts, account results or evidence scope',()=>{
  const check=b=>compare(b,second,'compact','witnesses');
  for(const edit of [
    x=>x.replay.checks.pop(), x=>x.replay.checks.reverse(), x=>x.replay.checks.push(x.replay.checks[0]),
    x=>x.replay.checks[2].receipts.orderedSha256='0'.repeat(64),
    x=>x.replay.checks[3].linked.adjacentWords--,
    x=>x.replay.checks[1].parentGas++, x=>x.replay.checks[0].state.report.changedAccounts--,
    x=>x.replay.ethrexPayloadOnly='1'.repeat(64), x=>x.currentTrustEstablished=true,
    x=>x.checked.observed.Participants--,x=>x.extra='irrelevant'
  ]){
    const b=JSON.parse(original);
    edit(b);
    assert.throws(()=>check(encoded(b)));
  }
  assert.throws(()=>check(Buffer.from(original.toString().replace('{','{"result":"discarded",'))));
});
