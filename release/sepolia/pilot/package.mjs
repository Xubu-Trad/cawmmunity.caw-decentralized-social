// Offline composition. The package checker consumes historical evidence and
// source bytes. It cannot authorize a transaction or certify an operator.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {base,inventory,root,sha} from './inventory.mjs';
import {budget,record} from './budget.mjs';
import {decisions} from './decisions.mjs';
import {checkCandidate} from '../check.mjs';
import {checkPackage} from '../review/package.mjs';
import {evaluateStage} from '../review/stage-gate.mjs';
import {genesis} from './plan.mjs';
import {rights} from './rights.mjs';
import {compare} from './terms.mjs';

const read=f=>readFileSync(new URL(f,import.meta.url));
const result=name=>read('./results/'+name+'.json');
const data=name=>JSON.parse(result(name));
const output=new URL('./manifest.json',import.meta.url);
const print=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const revision=/^[a-f0-9]{40}$/;
const funded='f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc';
const wallet='6c3c37b909a696c3e6f193c6703e15271479a78a44490923686b3b0206ed84c5';

export function reconcileFunding(o,x){
  assert.equal(o.currentBalance,false);
  assert.equal(o.independentOperatorProven,false);
  assert.deepEqual(o.reports.map(r=>r.block),[12339373,12339436,12339712]);
  assert.equal(x.block,12339359);
  assert.equal(x.accountRpcProofUsed,false);
  assert.equal(x.publicCawDeploymentVerified,false);
  assert.equal(x.independentOperatorProven,false);
  assert.equal(x.externalReceiptSetMatched,true);
  assert.deepEqual(x.receiptEngines,['Geth','EELS']);
  assert.equal(x.receipts.consensusReceiptsVerified,true);
  assert.equal(x.delta.before,null);
  const anchors=new Set();
  for(const r of o.reports){
    assert.equal(r.chainId,11155111);
    assert.equal(r.address,x.address);
    assert.equal(r.checkpoint.rotations,338);
    anchors.add(r.checkpoint.root);
    assert.equal(r.independentOperatorProven,false);
    assert.equal(r.before.exists,false);
    assert.equal(r.after.exists,true);
    assert.deepEqual(r.after,r.final);
    for(const k of ['wei','nonce','codeHash'])assert.equal(r.after[k],x.delta.after[k]);
    for(const k of ['hash','transactionsRoot','receiptsRoot'])assert.equal(r.funding[k],x[k]);
    assert.equal(r.funding.height,x.block);
    assert.equal(r.funding.receipts,x.receipts.matched);
    assert.equal(r.funding.logs,x.receipts.logs);
    assert.equal(r.funding.reverts,x.receipts.reverted);
    assert.equal(r.funding.orderedSha256,x.receipts.orderedSha256);
    assert.deepEqual(r.funding.deposit,x.deposit);
  }
  assert.equal(anchors.size,3);
  assert.equal(x.deposit.amountWei,'2500000000000000000');
  assert.equal(x.deposit.amountWei,x.delta.after.wei);
  assert.equal(x.delta.after.nonce,'0');
  return {block:x.block,hash:x.hash,receiptCount:x.receipts.matched,transaction:x.deposit.hash,
    historicalBalanceWei:x.delta.after.wei,startingRootIndependentlyAuthenticated:false};
}
export function handoff(x){
  assert.equal(x.result,'PASS_WITHIN_SCOPE');
  assert.equal(x.scope,'SIX_LOCAL_APPROVED_OPERATOR_TRANSFERS');
  assert.equal(x.chain,'isolated Anvil');
  assert.equal(x.decimals,18);
  assert.equal(x.sameSignedTransfer,true);
  assert.equal(x.independentParticipants,false);
  assert.equal(x.bindingTermsEnforced,false);
  const value=n=>BigInt(n)*10n**18n;
  const amounts=(credit,stake,earned)=>({credit:value(credit),stake:value(stake),direct:0n,earned:value(earned)});
  const stringify=row=>JSON.parse(JSON.stringify(row,(_,n)=>typeof n==='bigint'?String(n):n));
  const initial=amounts(79900,100,0);
  assert.deepEqual(x.reviewed,stringify(initial));
  const cases=[['unchanged',79900,100,0],['reward',84900,100,5000],['withdraw',75900,100,0],
    ['stake',75900,4100,0],['unstake',80000,0,0],['reward then withdraw',79900,100,5000]];
  assert.deepEqual(x.outcomes,cases.map(([name,credit,stake,earned])=>{
    const actual=amounts(credit,stake,earned);
    return stringify({name,actual,withdrawn:value(credit+stake),...compare(initial,actual)});
  }));
  return {observations:x.outcomes.length,withdrawals:x.outcomes.map(o=>o.withdrawn),
    compositionChangedAtEqualTotal:x.outcomes.filter(o=>o.bothTotals&&!o.bothComponents).length,
    bindingTermsEnforced:false};
}

export function evidence(){
  const files=[1,2,3].map(i=>result('gas'+i));
  const cost={...budget(files.map(b=>JSON.parse(b))),runSha256:files.map(sha)};
  assert.ok(print(cost).equals(result('budget')),'budget differs from retained gas runs');
  const rules=decisions();
  const seedChecks=[731,1653,20261214].map(seed=>{
    const v=data('seed'+seed);
    assert.equal(v.seed,seed);
    assert.equal(v.result,'PASS_WITHIN_SCOPE');
    assert.equal(v.independentOperators,false);
    assert.ok(v.users===10 && v.names===8 && v.counters.tx>=158 && v.counters.orders===2);
    assert.deepEqual([v.finalBacking,v.finalCredit,v.finalStake],['0','0','0']);
    return {seed,transactions:v.counters.tx,transcript:v.accountingSha256};
  });
  const a=data('preflight');
  const o=data('offline');
  const last=o.reports.at(-1);
  assert.ok(a.block>last.block && a.checkpoint.slot>last.checkpoint.slot);
  assert.equal(a.address,last.address);
  assert.equal(a.genesis,genesis);
  assert.equal(a.wei,last.final.wei);
  assert.equal(a.nonce,'0');
  assert.equal(a.targets.length,3);
  for(const [i,entry] of a.targets.entries()){
    assert.equal(entry.address,o.possibleAddressesIfNonceRemainedZero[entry.role].toLowerCase());
    assert.equal(entry.creationNonce,i);
    assert.equal(entry.absent,true);
  }
  assert.equal(a.gasLimitSum,cost.costs.deployer.limit);
  assert.equal(a.approvedWei,'0');
  assert.equal(a.reserveAtLimitsWei,cost.prices.find(x=>x.id==='50 gwei').deployerRemainingWei);
  const artifacts=data('artifacts');
  assert.equal(artifacts.uploaded,false);
  assert.equal(artifacts.pinned,false);
  const execution=data('execution'),funding=reconcileFunding(o,execution);
  const repeated=data('repeat');
  assert.deepEqual(repeated,{
    result:'PASS_WITHIN_SCOPE',scope:'OFFLINE_REPEAT_OF_FIXED_PUBLIC_INPUTS',
    localBinarySha256:execution.binarySha256,referenceBinarySha256:execution.binarySha256,
    sameBinary:true,funding,preflightBlock:a.block,checkedRoots:o.reports.length+1,
    latestNonce:a.nonce,addressesAbsent:true,publicCawDeploymentVerified:false,
    independentOperatorProven:false,liveBalance:false,pendingNonceChecked:false,signatureRequested:false,
    broadcast:false,results:Object.fromEntries(['offline','preflight','execution'].map(name=>[name,sha(result(name))]))
  });
  return {funding,fixedRepeatSha256:sha(result('repeat')),handoff:handoff(data('handoff')),
    addressCheckBlock:a.block,gasCeiling:cost.costs.deployer.limit,
    maxApprovedWei:cost.maximumApprovedWei,decisionTable:sha(print(rules)),interfaceRights:sha(print(rights())),seedChecks,
    staticPreview:artifacts.companion,readOnlyArchive:{cid:artifacts.root,sha256:artifacts.carSha256}};
}

export function compose(commit,tree){
  assert.ok(revision.test(commit)&&revision.test(tree)&&commit!==base,'separate exact source revision required');
  const candidate=checkCandidate(read('../candidate.json'));
  const old=checkPackage(read('../review/manifest.json'));
  assert.equal(old.packageSha256,funded);
  assert.equal(old.stage,'PREPARATION');
  assert.equal(sha(read('../review/contracts.json')),record);
  const cli=join(root,'release/sepolia/browser/adapter/package.mjs');
  const adapter=JSON.parse(execFileSync(process.execPath,[cli],{maxBuffer:8192,timeout:60000}));
  assert.equal(adapter.walletManifestSha256,wallet);
  assert.equal(adapter.publicTransactions,false);
  const build=JSON.parse(read('../review/contracts.json'));
  const checks=evidence();
  const sources=inventory();
  assert.equal(sources.tree,tree,'compare against the independently obtained Git source tree');
  return print({schema:'community-caw-pilot-preparation/1',sourceCommit:commit,parentCommit:base,sources,
    chainId:11155111,genesis,retained:{funded,wallet,contractRecord:record},
    compiler:build.compiler,contracts:Object.fromEntries(Object.entries(build.contracts).map(([name,r])=>
      [name,{creation:r.creationKeccak256,template:r.templateKeccak256,deployed:null}])),
    checks,blockers:candidate.blockers,decisions:'14_OPEN',publicAcceptance:'0/12 NOT_RUN',
    independentReview:'PENDING',liveWallet:'READ_ONLY',signatureRequested:false,publication:false,
    deploy:false,broadcast:false});
}
export function inspect(recordBytes,commit,tree){
  const desired=compose(commit,tree);
  assert.ok(desired.equals(recordBytes),'prepared package differs');
  assert.deepEqual(inventory(),JSON.parse(desired).sources,'changed during reading');
  return evaluateStage(sha(desired));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,commit,tree,...rest]=process.argv.slice(2);
  assert.ok(!rest.length && ['--record','verify','--require-ready'].includes(mode)&&
    revision.test(commit)&&revision.test(tree),'usage: package.mjs verify SOURCE_COMMIT SOURCE_TREE');
  if(mode==='--record')writeFileSync(output,compose(commit,tree),{flag:'wx'});
  const stage=inspect(readFileSync(output),commit,tree);
  console.log(JSON.stringify({...stage,sourceCommit:commit,tree,mode,claimsReplayed:false},null,2));
  if(mode==='--require-ready')process.exitCode=2;
}
