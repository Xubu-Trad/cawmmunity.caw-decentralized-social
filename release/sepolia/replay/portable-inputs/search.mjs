// Offline historical reference recovery. Neither an RPC receipt nor a transaction ID is accepted.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {cwd,offline} from '../onboard/source.mjs';
import {ancestry,blocks} from './ancestry.mjs';
import {census} from './prestate.mjs';
import {serialize} from './serialize.mjs';

const {getAddress,Transaction}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const sha=b=>createHash('sha256').update(b).digest('hex');
const mib=1048576;

export function request(record){
  assert.deepEqual(Object.keys(record).sort(),['kind','sender','signingHash']);
  assert.ok(record.kind==='transaction' && typeof record.signingHash==='string' &&
    /^0x[a-f0-9]{64}$/.test(record.signingHash));
  assert.ok(typeof record.sender==='string' && /^0x[a-fA-F0-9]{40}$/.test(record.sender));
  return Object.freeze({sender:getAddress(record.sender),signingHash:record.signingHash});
}

export function parseIntents(records){
  assert.ok(Array.isArray(records) && records.length>=1 && records.length<=4);
  const asks=records.map(request);
  assert.equal(new Set(asks.map(x=>x.signingHash+x.sender)).size,asks.length,'duplicate intent');
  return asks;
}

// A candidate has to be found exactly once across the entire two-block scope.
export function unique(rows,index){
  const matches=rows.flatMap(x=>x.found).filter(v=>v.request===index);
  assert.equal(matches.length,1,'unresolved or ambiguous');
  return matches[0];
}

function geth(work,hash,mode,query){
  const cmd=['run','-mod=readonly','../independent/'+mode+'.go',work,hash];
  if(query)cmd.push('--intent');
  return execFileSync('go',cmd,{cwd,env:offline(),timeout:180000,maxBuffer:mib,
    input:query && query.signingHash+' '+query.sender,stdio:[query?'pipe':'ignore','pipe','pipe']});
}

export function evaluate(input,target,asks){
  const {stats,body,header,witness}=input;
  assert.ok(blocks.includes(target));
  assert.equal(target.hash,header.hash);
  assert.equal(target.number,stats.block);
  assert.equal(header.transactions.length,body.transactions.length);
  const work=mkdtempSync(join(tmpdir(),'caw-bounded-history-'));
  try{
    for(const [key,value] of Object.entries({body,header,witness})){
      writeFileSync(join(work,key+'.json'),JSON.stringify(value),{mode:0o600,flag:'wx'});
    }
    geth(work,target.hash,'restore');
    const roots=selector=>decode(geth(work,target.hash,'roots',selector));
    const a=roots();
    assert.equal(a.Block,target.number);
    for(const k of ['StateRoot','ParentHash','Hash','ReceiptsRoot','TransactionsRoot']){
      assert.equal(a[k],header[k[0].toLowerCase()+k.slice(1)]);
    }
    assert.equal(a.Transactions,body.transactions.length);
    assert.equal(a.Transactions,a.Successful+a.Reverted);
    assert.equal(a.BlockGasUsed,Number(header.gasUsed));
    const found=[];
    for(const [i,raw] of body.transactions.entries()){
      const tx=Transaction.from(raw);
      assert.ok(tx.chainId===11155111n && tx.serialized===raw && tx.from);
      assert.equal(tx.hash,header.transactions[i]);
      for(const [pos,p] of asks.entries()){
        if(tx.from!==p.sender || tx.unsignedHash!==p.signingHash)continue;
        // Independently recover the signer and select the transaction in Go.
        const {Selected:s,...all}=roots(p);
        assert.deepEqual(all,{...a});
        assert.ok(s && [0,1].includes(s.Status) && s.Hash===tx.hash && s.Index===i &&
          getAddress(s.Sender)===p.sender && s.Nonce===tx.nonce);
        assert.ok(s.Status===1 || s.Logs===0);
        found.push({request:pos,block:target.number,index:i,transaction:s.Hash,
          status:s.Status===1?'SUCCESS':'REVERTED',logs:s.Logs,gasUsed:s.GasUsed});
      }
    }
    return {summary:{...stats,result:'PASS_WITHIN_SCOPE',executionReplayed:true,providerReceiptInput:false,
      stateRoot:a.StateRoot,transactionsRoot:a.TransactionsRoot,receiptsRoot:a.ReceiptsRoot,
      blockGas:a.BlockGasUsed,receiptGas:a.ReceiptCumulativeGas,success:a.Successful,reverted:a.Reverted,
      localBlockSha256:sha(snapshot(join(work,'block.json'),12*mib)),
      localReceiptsSha256:sha(snapshot(join(work,'receipts.json'),20*mib))},found};
  }finally{rmSync(work,{recursive:true,force:true})}
}

export async function fromBlock(dir,provider,target,asks,phase=()=>{}){
  phase('payload and parent state');
  const input=await census(target.number,provider,dir);
  const envelope=decode(snapshot(join(dir,'payload.json')));
  phase('reconstruct execution input');
  const {requestRoot,versionedHashes,sha256}=serialize(input,envelope);
  phase('execute and match');
  const row=evaluate(input,target,asks);
  return {...row,summary:{...row.summary,requestRoot,versionedHashes,sszSha256:sha256}};
}

// Return the first unavailable step for every archive even on complete failure.
// Keep local paths, source URLs, account selectors and engine diagnostics private.
class IncompleteArchive extends Error {
  constructor(attempts){
    super('Unresolved delivery. Do not resend.');
    this.attempts=attempts;
  }
}
export function describeFailure(error){
  return error instanceof IncompleteArchive ? error.attempts : [];
}

export async function search(periods,points,records,archives,profile='examples'){
  assert.ok(['examples','files'].includes(profile));
  const asks=parseIntents(records);
  assert.ok(Array.isArray(archives) && archives.length>=1 && archives.length<=3);
  assert.equal(new Set(archives.map(x=>resolve(x))).size,archives.length);
  const proof=await ancestry(periods,points);
  const attempts=[];
  for(const [i,archive] of archives.entries()){
    const rows=[];
    let stage='begin';
    try{
      for(const [index,t] of blocks.entries()){
        stage='history link '+t.number;
        assert.equal(proof.targets[index].hash,t.hash);
        const provider=profile==='files'?'files':index===0?'panda':'thirdweb';
        const label=profile==='files'?String(t.number):t.number+'-'+provider;
        rows.push(await fromBlock(join(archive,label),provider,t,asks,
          phase=>{stage=phase+' '+t.number}));
      }
    }catch{
      attempts.push({archive:i+1,result:'INCOMPLETE',stage});
      continue;
    }
    // A complete but ambiguous or absent match is never repaired by choosing
    // the first occurrence or widening the time window without permission.
    const matches=asks.map((_,j)=>unique(rows,j));
    attempts.push({archive:i+1,result:'PASS_WITHIN_SCOPE'});
    return {result:'PASS_WITHIN_SCOPE',scope:'TWO_HISTORICAL_NON_ADJACENT_SEPOLIA_BLOCKS',
      authority:'RELATIVE_TO_HISTORICAL_GETH_ROOT',startingTrustEstablished:false,
      profile,operatorIndependenceEstablished:false,statelessFixtureUsed:false,providerReceiptInput:false,
      transactionReferenceInput:false,selectorRequired:'SENDER_AND_UNSIGNED_TRANSACTION_DIGEST',
      publicCawDeploymentVerified:false,deploymentEnabled:false,signingEnabled:false,resubmitted:false,
      attempts,proof,blocks:rows.map(x=>x.summary),matches};
  }
  throw new IncompleteArchive(attempts);
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [periods,points,...archives]=process.argv.slice(2);
    const profile=archives[0]==='--files'?'files':'examples';
    if(profile==='files')archives.shift();
    assert.ok(periods && points && archives.length>0);
    let raw=Buffer.alloc(0);
    for await(const chunk of process.stdin){
      assert.ok(raw.length+chunk.length<=4096);
      raw=Buffer.concat([raw,chunk]);
    }
    const report=await search(resolve(periods),resolve(points),decode(raw),archives.map(x=>resolve(x)),profile);
    console.log(JSON.stringify(report,null,2));
  }catch(err){
    for(const step of describeFailure(err))console.error(JSON.stringify(step));
    console.error('INCOMPLETE. No unique, verified historical result. Do not resend.');
    process.exitCode=1;
  }
}
