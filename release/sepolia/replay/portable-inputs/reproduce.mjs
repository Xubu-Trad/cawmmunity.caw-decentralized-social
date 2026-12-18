// Run the bounded no-reference example end to end. Does not trust saved result JSON.
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {blocks} from './ancestry.mjs';
import {search,describeFailure} from './search.mjs';
import {positions} from './positions.mjs';
import {measure,preflight,reviewDiagnostic} from './measure.mjs';
import {headerControls,stateControls} from './controls.mjs';

const points=fileURLToPath(new URL('points/',import.meta.url));
const selectors=fileURLToPath(new URL('intent.json',import.meta.url));

export function sameObservation(row,account,gas){
  assert.equal(row.result,'PASS_WITHIN_SCOPE');
  assert.equal(gas.status,'PASS_WITHIN_SCOPE');
  assert.equal(account.result,'PASS_WITHIN_SCOPE');
  const {receipts,...tip}=gas.observation;
  assert.ok(row.executionReplayed && gas.matchedReferenceMeasurements && account.parentProofsVerified);
  assert.equal(account.inputSha256,row.sszSha256);
  assert.equal(gas.newInput,row.sszSha256);
  assert.deepEqual(account.anchors,[row.parentRoot,row.stateRoot]);
  assert.equal(row.parentRoot,tip.parentState);
  assert.equal(row.parent,tip.parentHash);
  assert.equal(account.block,row.block);
  assert.equal(account.hash,row.hash);
  assert.equal(account.report.accounts,row.accounts);
  assert.equal(account.report.keys,row.words);
  assert.equal(account.provider,gas.provider);
  assert.equal(row.requestRoot,tip.requestRoot);
  for(const key of ['hash','block','stateRoot','transactionsRoot','receiptsRoot'])assert.equal(tip[key],row[key]);
  assert.equal(row.versionedHashes,gas.versionedHashes);
  assert.ok(receipts.consensusReceiptsVerified && receipts.independentlyComputedCharges);
  assert.equal(receipts.matched,row.transactions);
  assert.equal(receipts.successful,row.success);
  assert.equal(receipts.reverted,row.reverted);
  assert.equal(receipts.blockGas,String(row.blockGas));
  assert.equal(receipts.cumulativeGas,String(row.receiptGas));
  assert.ok(!gas.publicCaw && !account.publicCawDeploymentVerified && row.providerReceiptInput===false);
}

// This command is intentionally narrower than search.mjs. It uses public controls,
// insists on a missing first copy, and checks the recorded success and revert.
export async function reproduce(periods,observer,archive,profile,args=[],progress=()=>{}){
  assert.ok(profile==='files' || profile==='examples');
  progress('observer checkout and Ethrex review pin');
  await preflight(observer,args);
  const records=decode(snapshot(selectors,1024));
  const missing=mkdtempSync(join(tmpdir(),'caw-empty-'));
  try{
    progress('continuity, archival fallback, transaction search');
    const recovery=await search(periods,points,records,[missing,archive],profile);
    assert.deepEqual(recovery.attempts.map(x=>x.result),['INCOMPLETE','PASS_WITHIN_SCOPE']);
    assert.equal(recovery.attempts[0].stage,'payload and parent state 12332195');
    assert.deepEqual(recovery.matches.map(x=>[x.block,x.index,x.status]),
      [[12333044,0,'SUCCESS'],[12333044,76,'REVERTED']]);
    assert.ok(!recovery.resubmitted && !recovery.signingEnabled && !recovery.startingTrustEstablished);
    const headers=await headerControls(points);
    const checks=[];
    for(const [i,t] of blocks.entries()){
      const label=profile==='files'?'files':i?'thirdweb':'panda';
      const dir=join(archive,profile==='files'?String(t.number):t.number+'-'+label);
      assert.ok(existsSync(dir));
      progress(t.number+' account reads');
      const account=await positions(t.number,label,dir);
      progress(t.number+' execution and settlement');
      const gas=await measure(observer,t.number,label,dir,args);
      progress(t.number+' controls');
      const row=recovery.blocks[i];
      sameObservation(row,account,gas);
      const wrong={...account,inputSha256:'0'.repeat(64)};
      assert.throws(()=>sameObservation(row,wrong,gas));
      assert.throws(()=>sameObservation(row,{...account,anchors:[...account.anchors].reverse()},gas));
      const refused=await stateControls(t,label,dir,records);
      assert.equal(refused.matched,i===0?0:2);
      checks.push({account,gas,refused,rejectedMismatchedInput:true,rejectedReversedRoots:true});
    }
    return {result:'PASS_WITHIN_SCOPE',scope:'HISTORICAL_SEPOLIA_FIXED_EXAMPLES',
      readOnly:true,initialTrustEstablished:false,operatorIndependenceEstablished:false,
      signingEnabled:false,publicCawDeploymentVerified:false,headers,recovery,checks};
  }finally{rmSync(missing,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [periods,observer,archive,profile,...args]=process.argv.slice(2);
    assert.ok(periods && observer && archive && profile);
    const result=await reproduce(resolve(periods),resolve(observer),resolve(archive),profile,args,
      label=>console.error('Checking',label));
    console.log(JSON.stringify(result,null,2));
  }catch(err){
    for(const step of describeFailure(err))console.error(JSON.stringify(step));
    console.error(reviewDiagnostic(err)??'INCOMPLETE. Keep the last attempted phase and inspect each command separately. Do not resend.');
    process.exitCode=1;
  }
}
