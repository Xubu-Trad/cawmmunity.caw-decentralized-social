// These checks exercise the end-of-run comparisons against earlier public
// measurements. They do not run the three execution clients.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {compareControl,replay} from './recover.mjs';
import {fileURLToPath} from 'node:url';

function prior(){
  const data=JSON.parse(readFileSync(new URL('../../accounts/verified.json',import.meta.url)));
  return {...data.blocks.find(x=>x.block===12332195),attempts:['INCOMPLETE','PASS_WITHIN_SCOPE']};
}
test('the prior Sepolia beacon account measurements agree with the R-02 references',()=>{
  compareControl(prior());
});
for (const [name,edit] of [
  ['another block',x=>x.block++],
  ['another block hash',x=>x.hash=x.stateRoot],
  ['different state',x=>x.stateRoot=x.receiptsRoot],
  ['swapped commitments',x=>[x.receiptsRoot,x.transactionsRoot]=[x.transactionsRoot,x.receiptsRoot]],
  ['missing first attempt',x=>x.attempts.shift()],
  ['extra receipt',x=>x.receipts.matched++],
  ['first column gas',x=>x.receipts.executionGas='17974496'],
  ['second column gas',x=>x.receipts.stateGas='44160389'],
  ['different receipt digest',x=>x.receipts.orderedSha256=x.transcriptSha256],
  ['different account digest',x=>x.accounts.orderedSha256=x.transcriptSha256],
  ['fewer storage words',x=>x.accounts.slots--],
  ['lost revert',x=>{x.receipts.reverted--;x.receipts.successful++;}],
  ['failed beacon check',x=>x.summary.beaconStorageVerified=false],
  ['public CAW claim',x=>x.summary.publicCawDeploymentVerified=true],
  ['no second receipt reader',x=>x.receiptEngines.pop()]
])test('require the exact recorded result · '+name,()=>{
  const x=prior();
  edit(x);
  assert.throws(()=>compareControl(x),assert.AssertionError);
});
test('a neighboring file cannot substitute for the block witness',async()=>{
  await assert.rejects(replay('',fileURLToPath(new URL('proof.mjs',import.meta.url)),{}),
    /Wrong historical block file/);
});
