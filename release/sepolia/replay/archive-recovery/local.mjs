// Read only the historical committee files, the complete ordinary proof
// directories and reviewed code. Do not import the old observer or any
// previously measured outcome. Charges are checked at receipt granularity.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {cwd,offline} from '../onboard/source.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {search,describeFailure} from '../portable-inputs/search.mjs';
import {positions} from '../portable-inputs/positions.mjs';
import {fromGeth,fromEels,compare} from '../receipts/compare.mjs';
import {execute} from '../diverse/engines.mjs';
import {list} from './periods.mjs';
import {identify,controls,limits,sha} from './references.mjs';
import {separate} from './records.mjs';
import {directory} from './rebuild.mjs';
import {prepare,write,scratch} from './deletion-input.mjs';

const points=fileURLToPath(new URL('../portable-inputs/points/',import.meta.url));
const {decodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');

// Run only on ordered envelopes after compare() validates the trie, canonical
// encoding, transaction types, hashes, status, order and cumulative values.
export function receiptAt(rows,index){
  assert.ok(Number.isSafeInteger(index) && index>=0 && index<rows.length);
  const fields=i=>{
    const data=rows[i].receipt;
    const type=parseInt(data.slice(2,4),16);
    assert.ok(type>=192 || (type>=1 && type<=4));
    const f=decodeRlp(type>=192?data:'0x'+data.slice(4));
    assert.ok(Array.isArray(f) && f.length===4 && Array.isArray(f[3]));
    return f;
  };
  const [status,cumulative,,logs]=fields(index);
  assert.ok(status==='0x01' || (status==='0x' && !logs.length));
  const delta=BigInt(cumulative)-(index?BigInt(fields(index-1)[1]):0n);
  assert.ok(delta>0n && delta<=BigInt(Number.MAX_SAFE_INTEGER));
  return {index,transaction:rows[index].transactionHash,status:status==='0x01'?'SUCCESS':'REVERTED',
    logs:logs.length,gasUsed:Number(delta)};
}

export function bindRows(requests,results,block,geth,eels){
  assert.equal(requests.length,results.length);
  for(const [i,item] of requests.entries()){
    assert.equal(item.request,i);
    const {index,transaction}=item;
    const found=results[i];
    assert.deepEqual(item,{request:found.request,block:found.block,index:found.index,transaction:found.transaction});
    if(item.block!==block)continue;
    const got=receiptAt(geth.receipts,index);
    assert.equal(got.transaction,transaction);
    assert.deepEqual(got,receiptAt(eels.receipts,index));
    assert.deepEqual(found,{request:i,block,...got});
  }
}

function evaluate(p,row,requests,results,engine){
  const {header,body,witness}=p.data;
  const {input,requestRoot,sha256}=p.full;
  assert.equal(row.sszSha256,sha256);
  assert.equal(row.requestRoot,requestRoot);
  const work=scratch(),other=scratch();
  try{
    for(const [name,value] of Object.entries({header,body,witness}))write(work,name,value);
    execFileSync('go',['run','-mod=readonly','../independent/restore.go',work,header.hash],
      {cwd,env:offline(),timeout:240000,killSignal:'SIGKILL',maxBuffer:1048576,stdio:['ignore','pipe','pipe']});
    assert.equal(sha(snapshot(join(work,'block.json'),12*1048576)),row.localBlockSha256);
    assert.equal(sha(snapshot(join(work,'receipts.json'),20*1048576)),row.localReceiptsSha256);
    const geth=fromGeth(work,header.hash);
    const eels=fromEels(input,engine.eels,other);
    const rust=execute(input,{binary:engine.binary,binarySha256:engine.binarySha256});
    const values=compare(input,header,geth,eels,rust);
    assert.equal(rust.requestRoot,requestRoot);
    assert.equal(values.matched,row.transactions);
    assert.equal(values.successful,row.success);
    assert.equal(values.reverted,row.reverted);
    assert.equal(values.blockGas,String(row.blockGas));
    assert.equal(values.cumulativeGas,String(row.receiptGas));
    assert.equal(values.consensusReceiptsVerified,true);
    bindRows(requests,results,p.block,geth,eels);
    // Accept no gaps, order changes, foreign identities or invalid payloads.
    for(const change of [
      r=>r.receipts.pop(),r=>r.receipts.reverse(),
      r=>{r.receipts[0].transactionHash=r.receipts[1].transactionHash},
      r=>{r.receipts[0].receipt+='00'},
      r=>{r.validationResult='00'.repeat(43)}
    ]){
      const bad=structuredClone(eels);
      change(bad);
      assert.throws(()=>compare(input,header,geth,bad,rust));
    }
    return values;
  }finally{
    rmSync(work,{recursive:true,force:true});
    rmSync(other,{recursive:true,force:true});
  }
}

export async function replay(root,history,source,note=()=>{}){
  let stage='select history';
  const step=s=>{stage=s;note(stage)};
  const summary={result:'INCOMPLETE',scope:'TWO_FIXED_SEPOLIA_BLOCKS',...limits,
    signingEnabled:false,readOnly:true,acquisitionNetwork:false,publicCawDeploymentVerified:false,
    currentCheckpointUsable:false,priorResultInput:false,observerCheckout:false,providerReceiptInput:false,
    independentlyTracedGasDimensions:false,receiptEngines:['Geth','EELS'],payloadOnly:'Ethrex',blocks:[]};
  try{
    const files=list(root);
    [history,source]=separate(history,source);
    directory(history);
    directory(source);
    for(const {file,expected} of files)assert.equal(sha(snapshot(join(history,file))),expected);
    const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_PYTHON:python,CAW_EELS_SOURCE:src}=process.env;
    step('local tools');
    assert.ok(binary && python && src);
    assert.match(binarySha256||'',/^[a-f0-9]{64}$/);
    const engine={binary,binarySha256,eels:{python,source:src}};
    step('transaction references without outcomes');
    const descriptors=decode(snapshot(controls,1024));
    const {report}=identify(source,descriptors);
    summary.references=report.results;
    step('signed history and local transaction search');
    const found=await search(history,points,descriptors,[source],'files');
    assert.equal(found.result,'PASS_WITHIN_SCOPE');
    assert.equal(found.proof.chain.Source,root);
    assert.equal(found.startingTrustEstablished,false);
    assert.equal(found.providerReceiptInput,false);
    assert.equal(found.transactionReferenceInput,false);
    assert.deepEqual(found.attempts,[{archive:1,result:'PASS_WITHIN_SCOPE'}]);
    assert.equal(found.blocks.length,blocks.length);
    summary.chain=found.proof.chain;
    for(const [i,target] of blocks.entries()){
      const {number:block,hash}=target;
      const row=found.blocks[i],ref=report.scope[i];
      step(block+' before and after account reads');
      assert.equal(summary.chain.targets[block],hash);
      assert.equal(row.hash,hash);
      assert.equal(row.block,block);
      assert.equal(ref.hash,hash);
      assert.equal(ref.root,row.transactionsRoot);
      assert.equal(ref.transactions,row.transactions);
      assert.equal(ref.headerGas,row.blockGas);
      const dir=join(source,String(block));
      directory(dir);
      const account=await positions(block,'files',dir);
      assert.ok(row.executionReplayed && account.parentProofsVerified);
      assert.equal(account.result,'PASS_WITHIN_SCOPE');
      assert.equal(account.hash,hash);
      assert.equal(account.inputSha256,row.sszSha256);
      assert.deepEqual(account.anchors,[row.parentRoot,row.stateRoot]);
      assert.equal(account.report.accounts,row.accounts);
      assert.equal(account.report.keys,row.words);
      assert.deepEqual(account.engines,['Geth','EELS']);
      assert.equal(account.postStateRpcUsed,false);
      step(block+' ordered execution and receipt comparison');
      const p=await prepare(block,dir);
      const receipts=evaluate(p,row,report.results,found.matches,engine);
      summary.blocks.push({block,hash,transactions:row.transactions,transactionsRoot:row.transactionsRoot,
        stateRoot:row.stateRoot,receiptsRoot:row.receiptsRoot,requestRoot:row.requestRoot,
        inputSha256:row.sszSha256,parentRoot:row.parentRoot,prestateProofs:row.proofResponses,
        balancesAndStorage:account.report,receipts,executionCheck:'Ethrex',receiptEngines:account.engines});
    }
    summary.counts=summary.blocks.reduce((n,{receipts:r})=>({transactions:n.transactions+r.matched,
      successful:n.successful+r.successful,reverted:n.reverted+r.reverted,logs:n.logs+r.logs}),
      {transactions:0,successful:0,reverted:0,logs:0});
    summary.binarySha256=binarySha256;
    summary.matches=found.matches;
    summary.receiptControlsRejected=5*summary.blocks.length;
    summary.executionVerified=true;
    summary.result='LOCAL_RECEIPT_REPLAY_ONLY';
  }catch(error){
    summary.firstUnavailable={stage,attempts:describeFailure(error)};
    note(stage,error);
  }
  return summary;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [root,periods,dir,...rest]=process.argv.slice(2);
  if(!root||!periods||!dir||rest.length){
    console.error('Use local.mjs HISTORICAL_ROOT PERIODS ASSEMBLED');
    process.exitCode=1;
  }else{
    const result=await replay(root,periods,dir,(s,e)=>console.error(e?'Stopped':'Checking',s));
    console.log(JSON.stringify(result,null,2));
    if(result.result!=='LOCAL_RECEIPT_REPLAY_ONLY')process.exitCode=2;
  }
}
