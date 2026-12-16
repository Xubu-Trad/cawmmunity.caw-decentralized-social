// Compare local output to a separate conservation model and a pinned reference.
// All values below are tCAW. There is no signing or network dependency.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {quote, U, charges} from '../../continuity/decisions/reconcile.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const digest='3a7228bef1d00e2d99eba45ec33843223597daef568e9abe8ec3a93060748b1f';
const four='7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7';
const testRuntime='0x00509ca7bafaa5dd4b946522dd8c4c6f341eb73306120262525e0c225263c37f';
const most=10000, amount=2_000_000_000_000n*U;
const post=charges.publish;
const deposit=35000n*U, staked=10000n*U;
const payout=deposit-staked+post.pool+staked;
const nameCost=quote('lastbird'), otherCost=quote('firstbird');

export function checkEconomics(record) {
  assert.equal(record.offline,true);
  assert.equal(record.artifact,four);
  assert.equal(record.testRuntime,testRuntime);
  assert.match(record.sharedRoot,/^0x[0-9a-f]{64}$/);
  assert.equal(record.sharedGrants,most-1);
  assert.equal(record.unit,'test token base units');
  assert.equal(record.branches.length,2);
  const roots=new Set([record.sharedRoot]);
  for (const [index,b] of record.branches.entries()) {
    assert.equal(b.lastGrantActor,most+index);
    assert.equal(b.receiverActor,most+1-index);
    assert.equal(b.receiverClaimed,false);
    assert.equal(b.accepted,most);
    assert.equal(b.stockAfterReturn,String(amount));
    assert.equal(b.registrationSink,String(nameCost+otherCost));
    assert.equal(post.direct,0n);
    assert.equal(b.lifetimeEarnings,String(post.pool));
    assert.equal(b.receivedAtExit,String(payout));
    assert.equal(b.remainingStake,'0');
    assert.equal(b.remainingCredit,'0');
    const untouched=amount*BigInt(most-3);
    const seller=amount-nameCost-deposit, payer=amount-otherCost-post.gross;
    const total=untouched+seller+payer+BigInt(b.stockAfterReturn)+BigInt(b.receivedAtExit)+BigInt(b.registrationSink);
    assert.equal(String(total),b.finalSum);
    assert.equal(total,BigInt(most)*amount);
    assert.deepEqual(b.refused,[
      'claim/AlreadyClaimed','claim/ClaimsExhausted','claim/AlreadyClaimed',
      'claim/ClaimsExhausted','claim/AlreadyClaimed',
      'execute/OWNER_EPOCH','execute/OWNER_EPOCH','execute/OWNER_EPOCH',
      'claim/ClaimsExhausted'
    ]);
    assert.match(b.endRoot,/^0x[0-9a-f]{64}$/);
    assert.ok(!roots.has(b.endRoot),'branches have distinct closing owners');
    roots.add(b.endRoot);
  }
}

export function validate(bytes) {
  checkEconomics(JSON.parse(bytes));
  assert.equal(hash(bytes),digest,'different recorded EVM output');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.equal(process.argv.length,3,'give a fresh grants.json');
  validate(readFileSync(new URL('./grants.json',import.meta.url)));
  validate(readFileSync(process.argv[2]));
  console.log('PASS_WITHIN_SCOPE · 9,999 shared grants · both final orders · 40,000 tCAW exits');
}
