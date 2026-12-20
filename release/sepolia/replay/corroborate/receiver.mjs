// Run with a pinned checkout, already installed dependencies and a clean
// local site build. The browser kit is written last. No command signs, sends,
// requests a wallet, or reads an acceptance report from the transport.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkPackage,inputs} from '../../review/package.mjs';
import {check as checkContracts,rebuild} from '../../review/contracts.mjs';
import {buildInventory,checkInventory} from '../../browser/review.mjs';
import {checkCandidate} from '../../check.mjs';
import {run as recover,selection} from './offline.mjs';
import {prepare,kit} from './browser-kit.mjs';

const read=n=>readFileSync(new URL('../../'+n,import.meta.url));
const sha=value=>createHash('sha256').update(value).digest('hex');
const reviewed='f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc';
const exact=value=>/^[0-9a-f]{64}$/.test(value);

export function preflight(fingerprint){
  const manifest=read('review/manifest.json');
  assert(fingerprint===reviewed&&sha(manifest)===fingerprint,'check the externally approved inventory digest');
  const stage=checkPackage(manifest);
  assert(stage.packageSha256===fingerprint&&stage.stage==='PREPARATION'&&
    stage.nextStage==='REVIEWED_CANDIDATE'&&stage.outstanding.length===7&&
    ['walletEnabled','signingEnabled','deploymentEnabled','broadcastEnabled'].every(k=>stage[k]===false),
    'preparation guard changed');
  const c=checkCandidate(read('candidate.json'));
  assert(c.sepolia==='BLOCKED'&&c.deploymentEnabled===false&&inputs.length===133&&
    c.localInputsChecked===148&&c.fundedInputsChecked===121&&c.blockers.length===5,'candidate changed');
  return {...stage,sourceFiles:inputs.length,candidateSha256:c.candidateSha256,
    candidateInputs:c.localInputsChecked,fundedInputs:c.fundedInputsChecked,blockers:c.blockers};
}

// Fail before writing the kit if the account proofs and the browser selection
// disagree. The authenticated result is always recomputed by recover() below.
export function bind(a,b){
  const z=a.snapshots?.at(-1);
  assert(a.network===11155111&&a.scope==='HISTORICAL_ONLY'&&a.slot===11833600&&
    a.snapshots.length===2&&z.height===12373674&&a.receipts===152&&b.rows.length===a.receipts&&
    b.txs.length===a.receipts&&b.block.hash===z.hash&&b.block.stateRoot===z.stateRoot&&
    b.block.receiptsRoot===a.receiptRoot&&b.block.parentHash===b.parent.hash&&
    b.proof.execution.hash===z.hash&&Number(b.proof.update.data.finalized_header.beacon.slot)===a.slot&&
    b.proof.update.data.finalized_header.execution_block_hash===z.hash,'block and proof disagreement');
  assert(a.executionReplayed===false&&a.initialTrustEstablished===false&&a.independentCustody===false&&
    a.deploymentApproved===false&&a.signingEnabled===false&&a.publicTransactions===false&&
    a.fundedUsernameRecovered===false&&a.currentBalanceProven===false&&a.spendingApprovedWei==='0',
    'unsupported release claim');
  return {network:a.network,scope:a.scope,checkpoint:a.checkpoint,slot:a.slot,block:z.height,
    blockHash:z.hash,stateRoot:z.stateRoot,receiptRoot:a.receiptRoot,receipts:a.receipts,
    historicalAccountHeights:a.snapshots.map(s=>s.height)};
}

export async function run(args){
  assert(args.length===7,'receiver.mjs EXPECTED_MANIFEST VERIFIER_SOURCE INPUTS WORK START_ROOT GETH_SHA256 NEW_KIT');
  const [pin,verifier,folder,work,root,engine,destination]=args;
  assert(exact(engine)&&!existsSync(destination)&&[folder,work].every(d=>
    resolve(d)!==resolve(destination)&&!resolve(destination).startsWith(resolve(d)+'/')),'separate new output');
  selection(root,resolve(folder),resolve(work));
  const stage=preflight(pin);
  const source=await rebuild(resolve(verifier));
  const contracts=checkContracts(source,read('review/contracts.json'));
  const browser=checkInventory(buildInventory(),read('browser/review.json'));
  const verified=await recover(['--verify',folder,work,root,engine]);
  const record=bind(verified,prepare(folder));
  assert.deepEqual(preflight(pin),stage,'package changed');
  const built=await kit(folder,destination);
  return {schema:'caw/sepolia/offline-reader-preparation/1',...stage,node:process.version,
    localRebuild:{contracts,browser},verified:record,kit:built,browserTestRequired:true,
    independentReview:'PENDING',initialTrustEstablished:false,executionReplayed:false,
    independentCustody:false,currentBalanceProven:false,fundedUsernameRecovered:false,
    publicTransactions:false,spendingApprovedWei:'0'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(e=>{
    console.error('INCOMPLETE. Check the package, verifier source, dependencies and history.');
    if(e.code==='ERR_ASSERTION')console.error(String(e.message).split('\n')[0].slice(0,140));
    process.exitCode=1;
  });
}
