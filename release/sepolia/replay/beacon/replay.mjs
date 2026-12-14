// Re-run the full historic decoder and compare measurements, never verdict files as trust.
import {strict as assert} from 'node:assert';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isAbsolute,resolve} from 'node:path';
import {parse,verify,pinned} from './first.mjs';
import {run} from '../accounts/historical.mjs';

export function reconcile(outcome,history,reference,digest){
  assert.equal(history.result,'PASS_WITHIN_SCOPE');
  assert.equal(history.publicFundedAccountVerified,false);
  assert.deepEqual(history.checkpoint,outcome.verified);
  assert.equal(history.source.pin,outcome.options.pin);
  assert.equal(history.source.root,outcome.report.beacon);
  assert.equal(history.source.finalized,outcome.report.descendant.hash);
  assert.equal(history.source.operatorIndependenceEstablished,false);
  assert.equal(history.source.trustlessBootstrap,false);
  const expected=structuredClone(reference.blocks);
  assert.equal(expected.length,2);
  for(const block of expected)block.binarySha256=digest;
  assert.deepEqual(history.blocks,expected);
  const rows=history.blocks.map(b=>({
    block:b.block,transactionsRoot:b.transactionsRoot,receiptsRoot:b.receiptsRoot,
    stateRoot:b.stateRoot,transactions:b.transactions,matched:b.receipts.matched,
    reverted:b.receipts.reverted,logs:b.receipts.logs,receiptDigest:b.receipts.orderedSha256,
    accountDigest:b.accounts.orderedSha256,readSlots:b.accounts.slots
  }));
  assert.deepEqual(rows.map(b=>[b.block,b.transactions,b.matched,b.reverted,b.logs,b.readSlots]),
    [[12332195,105,105,4,285,4],[12333044,117,117,3,343,4]]);
  return {...outcome.report,scope:'HISTORICAL_BEACON_FIRST_REPLAY',blocks:rows,ethrex:digest};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_PYTHON:python,CAW_EELS_SOURCE:source}=process.env;
    const [archive,finality,...options]=process.argv.slice(2);
    assert.ok([archive,finality,binary,source,python].every(s=>s && isAbsolute(s)));
    const outcome=await verify(parse(options));
    const history=await run(outcome.options,{binary,binarySha256,eels:{python,source}},archive,finality);
    const ref=fileURLToPath(new URL('../accounts/verified.json',import.meta.url));
    const baseline=pinned(ref,'f68b637da37a462f074ce35313b3f82d209f9d58edac01df58a7fe52c1296122',1048576);
    console.log(JSON.stringify(reconcile(outcome,history,baseline,binarySha256),null,2));
  }catch{
    console.error('INCOMPLETE. Check the checkpoint, history, engine pins, witnesses and comparison separately.');
    process.exitCode=1;
  }
}
