// Replay the one historical block authenticated through the R-02 start.
// No live endpoint, user wallet, trusted result file or funded account is used.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {full,inputs} from './proof.mjs';
import {enroll,pinned} from '../../onboard/checkpoint.mjs';
import {materialize,unpack} from '../../onboard/stateless.mjs';
import {restore} from '../../onboard/recover.mjs';
import {rebuild} from '../../onboard/account.mjs';
import {decode} from '../../independent/anchor.mjs';
import {snapshot} from '../../independent/acquire.mjs';
import {sha} from '../../diverse/engines.mjs';
import {verifyReceipts} from '../../receipts/compare.mjs';
import {compare,readEels} from '../../accounts/reads.mjs';

const {keccak256,decodeRlp}=createRequire(new URL('../../../browser/package.json',import.meta.url))('ethers');
const inputSha256='12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73';
const save=(path,data)=>writeFileSync(path,data,{flag:'wx',mode:0o600});

// End-of-run regression checks for this one previously observed block. They
// supplement the root checks and are never a substitute for live computation.
export function compareControl({block,hash,transactions,stateRoot,transactionsRoot,receiptsRoot,
  transcriptSha256,attempts,receiptEngines,receipts,accounts,summary}){
  assert.equal(block,12332195);
  assert.equal(hash,'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5');
  assert.equal(stateRoot,'0xd045337c7a3924d2bcac1829ffb32a67fa6e44894b17b0188e3cec142ad24170');
  assert.equal(transactionsRoot,'0x5056144c5cb7f590917c06ef8e6234d5541be7eee0d581f9e3940eedf644d9a3');
  assert.equal(receiptsRoot,'0x5608cf435c531a6a2fea1a5253702688c91f2d254cc9539ab638c25bcc7d04d1');
  assert.equal(transactions,105);
  assert.equal(summary.hash,hash);
  assert.equal(summary.stateRoot,stateRoot);
  assert.equal(summary.beaconStorageVerified,true);
  assert.equal(summary.publicCawDeploymentVerified,false);
  assert.deepEqual(attempts,['INCOMPLETE','PASS_WITHIN_SCOPE']);
  assert.deepEqual(receiptEngines,['Geth','EELS']);
  assert.equal(receipts.consensusReceiptsVerified,true);
  assert.deepEqual([receipts.matched,receipts.successful,receipts.reverted,receipts.logs],[105,101,4,285]);
  assert.deepEqual([receipts.executionGas,receipts.stateGas,receipts.cumulativeGas,receipts.blockGas],
    ['17974497','44160390','60663023','44160390']);
  assert.equal(receipts.orderedSha256,'7999b7ba5ddf5ec2dfd6498066ae2822de094a6a8291e615b5cf9f4aeaff5af4');
  assert.equal(transcriptSha256,'b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd');
  assert.deepEqual([accounts.matched,accounts.proofs,accounts.slots],[2,2,4]);
  assert.equal(accounts.orderedSha256,'eebaa76ec31aadd6c019b57541a095a0086db7b5da47e8db232617984b6a187e');
}

export async function replay(periods,source,engine){
  const raw=snapshot(source,16*1048576);
  assert.equal(sha(raw),inputSha256,'Wrong historical block file');
  const data=inputs();
  // Check both paths, the original clock and the later committee chain first.
  const history=await full(periods,data);
  assert.equal(history.longHistoryChecked,true);
  const {plan,pairs,bootstrap,tipRecord:{at,update,execution}}=data;
  const {tip,executionBlock:block}=history;
  const work=mkdtempSync(join(tmpdir(),'caw-r02-check-'));
  try{
    const path=name=>join(work,name);
    const file=path('link.json'),receipt=path('observer'),proof=path('proof.json'),
      input=path('block.ssz'),archive=path('reconstructed');
    save(file,JSON.stringify({...plan,proofs:[...plan.proofs,pairs[0]]}));
    save(proof,JSON.stringify({at,bootstrap,execution,update}));
    save(input,raw);
    const enrolled=await enroll(file,tip.beacon,receipt,'observe');
    assert.equal(enrolled.execution,tip.execution);
    const fingerprint=enrolled.receiptSha256;
    const built=await materialize(file,receipt,fingerprint,proof,input,inputSha256,archive);
    assert.equal(built.hash,history.executionHash);
    assert.equal(built.block,block);
    assert.equal(built.startingRoot,history.startingRoot);
    assert.equal(built.checkpoint,tip.slot);
    assert.ok(built.receiptsReconstructed && built.executionReplayed);
    // EELS receives the SSZ input. Geth supplies its own receipt bytes.
    const guest=verifyReceipts({input:raw,header:execution,dir:archive,work,engine});
    for(const k of ['successful','reverted'])assert.equal(guest.receipts[k],built[k]);
    assert.equal(guest.receipts.matched,built.transactions);
    const recovery=await restore({file,receipt,fingerprint,block,archives:[path('absent'),archive]});
    assert.equal(recovery.mode,'observe');
    assert.equal(recovery.kind,'beacon');
    assert.equal(recovery.hash,built.hash);
    assert.ok(recovery.executionReplayed && recovery.externalTrustRequired);
    // Repeat the parent and child queries directly. Do not pass Geth's answers
    // to EELS. Both header/state pairs are derived from the authenticated block.
    const tape=await pinned(file,receipt,fingerprint,link=>rebuild(archive,link,null,null));
    const bytes=snapshot(join(archive,'beacon-reads.json'));
    assert.equal(sha(bytes),tape.transcriptSha256);
    assert.equal(tape.transcriptSha256,recovery.transcriptSha256);
    assert.deepEqual(tape.summary,recovery.summary);
    const parent=unpack(raw,execution).witness.headers.at(-1);
    assert.equal(keccak256(parent),execution.parentHash);
    const anchors=[[execution.parentHash,decodeRlp(parent)[3]],[built.hash,built.stateRoot]];
    const rows=decode(bytes);
    const answer=readEels({...engine.eels,work,rows,anchors,file:input});
    const accounts=compare(rows,anchors,answer,guest);
    assert.equal(tape.count,accounts.matched);
    const {stateRoot,hash,transactionsRoot,receiptsRoot,transactions}=built;
    const {attempts,summary,transcriptSha256}=recovery;
    const outcome={block,hash,transactions,stateRoot,transactionsRoot,receiptsRoot,
      attempts,summary,transcriptSha256,anchors,accounts,...guest};
    compareControl(outcome);
    return {result:'PASS_WITHIN_SCOPE',scope:'R02_HISTORICAL_BEACON_ACCOUNT_REPLAY',
      chainId:11155111,observer:tip.slot,start:history.slot,startingRoot:history.startingRoot,
      historicalClock:at,finalized:history.finalizedSlot,participants:history.participants,
      route:history.route,laterSlot:history.laterSlot,rotations:history.rotations,inputSha256,
      executionReplayed:true,retainedInputs:true,initialTrustEstablished:false,
      independentlyOperated:false,externalArchiveVerified:false,publicCawDeploymentVerified:false,
      signingEnabled:false,deploymentEnabled:false,outcome};
  }finally{
    rmSync(work,{recursive:true,force:true});
  }
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [periods,source,...extra]=process.argv.slice(2);
  try{
    assert.ok(periods&&source&&extra.length===0);
    const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_SOURCE:dir,CAW_EELS_PYTHON:python}=process.env;
    assert.ok(binary && /^[a-f0-9]{64}$/.test(binarySha256||'') && dir && python);
    console.log(JSON.stringify(await replay(resolve(periods),resolve(source),
      {binary,binarySha256,eels:{source:dir,python}}),null,2));
  }catch{
    console.error('INCOMPLETE. Check R-02, the committee cache, block 12332195 and the locked Geth, EELS and Ethrex tools.');
    process.exitCode=1;
  }
}
