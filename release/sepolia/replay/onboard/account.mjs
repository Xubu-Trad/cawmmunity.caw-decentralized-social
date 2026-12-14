// Rebuild only inside the caller's private, fresh snapshot. The caller supplies
// a verified history link and the user's own separate deployment and intent.
// No saved response transcripts or network providers are consulted here.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {lstatSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {descriptor,signedCandidate} from '../../browser/continuity/match.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {accountSummary} from '../portable/archive.mjs';
import {collect} from '../portable/reads.mjs';
import {cwd,offline,withSource} from './source.mjs';

const {getAddress,keccak256}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const check=ok=>{if(!ok)throw Error('Incomplete account evidence');};
const sha=data=>createHash('sha256').update(data).digest('hex');
const hash=value=>typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value);
const save=(file,data)=>writeFileSync(file,data,{mode:0o600,flag:'wx'});

function go(main,args,input){
  return JSON.parse(execFileSync('go',['run','-mod=readonly',main,...args],{
    cwd,env:offline(),input,timeout:210000,maxBuffer:32*1048576,
    stdio:[input?'pipe':'ignore','pipe','pipe']
  }).toString('utf8'));
}

// Match signed bytes before assigning meaning to any RPC label. The saved
// authorization digest never enters command arguments or generated metadata.
export function select(dir,record,digest){
  const rows=go('../recovery/index.go',[],snapshot(join(dir,'block.json'),12*1048576));
  check(Array.isArray(rows) && rows.length>0 && rows.length<=4096);
  let selected;
  for(const [index,row] of rows.entries()){
    if(!row.To || getAddress(row.To)!==record.contracts.FundedWallet.address)continue;
    check(typeof row.Raw==='string' && row.Raw.length<=262146);
    if(!signedCandidate(row.Raw,record,digest))continue;
    check(!selected && keccak256(row.Raw)===row.Hash);
    selected={hash:row.Hash,raw:row.Raw,index};
  }
  check(selected);
  return selected;
}

export async function rebuild(dir,link,lookup,deployment,supplement=false){
  dir=resolve(dir);
  check(typeof supplement==='boolean' && link.chainId===11155111 &&
    link.historicalLinkVerified===true && hash(link.startingRoot));
  const funded=lookup!=null || deployment!=null;
  const transcript=join(dir,funded?'funded-reads.json':'beacon-reads.json');
  const recordFile=join(dir,'independent-record.json');
  check(!lstatSync(transcript,{throwIfNoEntry:false}) &&
    (!funded || !lstatSync(recordFile,{throwIfNoEntry:false})));
  let bytes,record,digest;
  if(funded){
    check(typeof deployment==='string' && lookup?.kind==='funded' &&
      Object.keys(lookup).sort().join(',')==='deploymentSha256,digest,kind' && hash(lookup.digest));
    bytes=snapshot(deployment,32768);
    check(sha(bytes)===lookup.deploymentSha256);
    record=descriptor(decode(bytes));
    digest=lookup.digest;
  }

  const proof=decode(snapshot(join(dir,'finality.json')));
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
  const tip=verifyFinality(link.startingRoot,proof,proof.at);
  check(tip.chainId===11155111 && tip.bootstrapSlot===link.slot && tip.finalizedSlot<=link.checkpoint &&
    Object.hasOwn(link.blocks,tip.executionBlock) && link.blocks[tip.executionBlock]===tip.executionHash);
  const selected=funded?select(dir,record,digest):null;
  const args=[dir,tip.executionHash];
  const inclusion=go('../independent/roots.go',args);
  const execution=go('.',selected?[...args,selected.hash]:args);
  for(const report of [inclusion,execution]){
    check(report.Block===tip.executionBlock && report.Hash===tip.executionHash &&
      report.ParentHash===proof.execution.parentHash && report.StateRoot===tip.stateRoot &&
      report.TransactionsRoot===proof.execution.transactionsRoot &&
      report.ReceiptsRoot===proof.execution.receiptsRoot &&
      report.Transactions>0 && report.Transactions===report.Successful+report.Reverted);
  }
  check(inclusion.Transactions===execution.Transactions && inclusion.Successful===execution.Successful);
  const context={tip,execution,timestamp:tip.executionTime};
  if(selected){
    const receipt=execution.Selected;
    check(receipt?.status==='0x1' && receipt.transactionHash===selected.hash &&
      BigInt(receipt.transactionIndex)===BigInt(selected.index));
    Object.assign(context,{record,digest,raw:selected.raw});
  }
  // collect() checks the complete ordered transcript once again in memory.
  const packet=await withSource(dir,tip.executionHash,rpc=>collect(context,[rpc]),supplement);
  const summary=funded?accountSummary(packet.result):packet.result;
  const transcriptSha256=sha(packet.body);
  if(funded)save(recordFile,bytes);
  save(transcript,packet.body);
  return {count:packet.count,requests:packet.requests,transcriptSha256,summary};
}
