// Independent of replay scheduling. A past observation cannot refresh a start.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
import {stamp} from './collect.mjs';

export function compareCycle(atReview,offline){
  assert.deepEqual(Object.keys(atReview).sort(),['receipt','report']);
  assert.deepEqual(Object.keys(offline).sort(),['receipt','report']);
  const {scope,checkedAt,expires,remainingWithMargin,...peer}=atReview.report;
  const {scope:accept,checkedAt:t,secondsRemaining,...chain}=atReview.receipt;
  assert.equal(scope,'RECENT_RELATIVE_TO_CALLER_PINS');
  assert.equal(accept,'RECENT_RELATIVE_TO_EXTERNAL_PINS');
  assert([t,checkedAt,expires,remainingWithMargin,secondsRemaining].every(Number.isSafeInteger));
  assert(peer.longHistoryRechecked===true&&peer.checkpoints===12&&chain.checkpoints===12);
  assert(checkedAt>=t&&t>=chain.latest.observedAt&&t>=chain.point.at);
  assert.equal(expires,stamp(peer.freshStart)+3600);
  assert.equal(expires,chain.point.expires);
  assert.equal(secondsRemaining,expires-t);
  assert.equal(remainingWithMargin,expires-checkedAt-15);
  assert(remainingWithMargin>0);
  assert.deepEqual(offline.report,{...peer,scope:'HISTORICAL_ONLY'});
  assert.deepEqual(offline.receipt,{...chain,scope:'HISTORICAL_ONLY'});
  assert.equal(peer.laterSlot,chain.head.signedSlot);
  assert.equal(peer.laterExecution,chain.head.head);
  assert.equal(peer.nextCheckpoint,chain.latest.checkpoint);
  assert.equal(peer.freshStart,chain.point.slot);
  assert.equal(peer.firstSignedSlot,chain.point.finalized);
  assert.equal(peer.execution,chain.point.hash);
  for(const key of ['publicTransactions','signingEnabled','fundedDeployment','independentCustody',
    'initialTrustEstablished','independentOperationProved']){
    assert.equal(peer[key],false);
    assert.equal(chain[key],false);
  }
  return 'HISTORICAL_ONLY';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const here=join(dirname(fileURLToPath(import.meta.url)),'peer-cycle');
  const get=p=>JSON.parse(readFileSync(p,'utf8'));
  assert.equal(process.argv.length,3,'supply an independently recomputed offline report');
  const fresh=get(process.argv[2]);
  assert.deepEqual(fresh,get(join(here,'historical.json')));
  console.log(compareCycle(get(join(here,'current-at-review.json')),fresh));
}
