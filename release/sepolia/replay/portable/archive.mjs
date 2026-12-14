// Build a portable copy without teaching the offline reader to use a network.
// The only external inputs are a separately chosen root, operator choices,
// a sealed set of block files and (for CAW) the independent record and digest.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {closeSync,constants,fstatSync,mkdirSync,mkdtempSync,openSync,readSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {descriptor,signedCandidate} from '../../browser/continuity/match.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {recoverFromArchives} from '../recovery/recover.mjs';
import {collect,endpoint,recheck} from './reads.mjs';

const {getAddress,keccak256,formatEther}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const limits={'finality.json':1,'block.json':12,'receipts.json':20,'witness.json':64};
const check=v=>{if(!v)throw Error('Incomplete archive');};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=x=>typeof x==='string' && /^0x[0-9a-f]{64}$/.test(x);
const json=bytes=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes));
const save=(dir,name,bytes)=>writeFileSync(join(dir,name),bytes,{mode:0o600,flag:'wx'});
const mib=1048576;

function bounded(path,max){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
  try{
    const stat=fstatSync(fd);
    check(stat.isFile() && stat.size>0 && stat.size<=max);
    const data=Buffer.alloc(stat.size);
    for(let n=0;n<data.length;){
      const count=readSync(fd,data,n,data.length-n);
      check(count>0);
      n+=count;
    }
    check(readSync(fd,Buffer.alloc(1))===0);
    return data;
  }finally{closeSync(fd);}
}

function go(main,args=[],input){
  return JSON.parse(execFileSync('go',['run','-mod=readonly',main,...args],{
    cwd:fileURLToPath(new URL('../geth/',import.meta.url)),input,timeout:210000,maxBuffer:32*mib,
    stdio:[input?'pipe':'ignore','pipe','pipe'],
    env:{...process.env,GOTOOLCHAIN:'local',GOWORK:'off',CGO_ENABLED:'0',GOPROXY:'off',GOFLAGS:''}
  }).toString('utf8'));
}

function fundedInput(recordBytes,lookup){
  check(lookup?.kind==='funded' && Object.keys(lookup).length===3 && hash(lookup.digest) &&
    typeof lookup.deploymentSha256==='string' && sha(recordBytes)===lookup.deploymentSha256);
  return {record:descriptor(json(recordBytes)),digest:lookup.digest};
}

// Select locally by signed intent. A provider never learns the digest from us.
function choose(block,{record,digest}){
  const rows=go('../recovery/index.go',[],block);
  const wallet=record.contracts.FundedWallet.address;
  let found;
  for(const [index,row] of rows.entries()){
    if(!row.To || getAddress(row.To)!==wallet || !signedCandidate(row.Raw,record,digest))continue;
    check(!found && row.Raw.length<=262146 && keccak256(row.Raw)===row.Hash);
    found={hash:row.Hash,raw:row.Raw,index};
  }
  check(found);
  return found;
}

function replay(dir,root,selected,proof){
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
  const tip=verifyFinality(root,proof,proof.at);
  const execution=go('.',[dir,tip.executionHash,...(selected?[selected.hash]:[])]);
  check(tip.chainId===11155111 && execution.Block===tip.executionBlock &&
    execution.Hash===tip.executionHash && execution.StateRoot===tip.stateRoot &&
    execution.TransactionsRoot===proof.execution.transactionsRoot &&
    execution.ReceiptsRoot===proof.execution.receiptsRoot &&
    execution.Transactions===execution.Successful+execution.Reverted);
  if(selected)check(execution.Selected?.status==='0x1' &&
    execution.Selected.transactionHash===selected.hash &&
    BigInt(execution.Selected.transactionIndex)===BigInt(selected.index));
  return {tip,execution,timestamp:tip.executionTime};
}

// Deterministic local display. No markup, public post body, signature,
// lookup digest, response text or provider-supplied narrative in the result.
export function accountSummary({reports,op,gasPayer,txHash}){
  const amounts=state=>({
    owner:state.owner,epoch:String(state.epoch),
    availableIncludingPending:formatEther(state.credit),staked:formatEther(state.stake),
    total:formatEther(state.credit+state.stake),
    lifetimeDirect:formatEther(state.direct),lifetimeStaking:formatEther(state.rewards)
  });
  return {action:op,transaction:txHash,gasPayer,unit:'test CAW',
    accounting:'Available includes pending rewards. Lifetime earnings are shown separately and never added again.',
    accounts:reports.map(({name,role,before,after})=>({
      name,role,before:amounts(before),after:amounts(after),
      totalChange:formatEther(after.credit+after.stake-before.credit-before.stake)
    }))};
}

async function prepare({root,dir,files,recordBytes,lookup}){
  const funded=recordBytes?fundedInput(recordBytes,lookup):null;
  const selected=funded?choose(files['block.json'],funded):null;
  const context=replay(dir,root,selected,json(files['finality.json']));
  if(funded)Object.assign(context,funded,{raw:selected.raw});
  return context;
}

export async function archive({mode,root,source,destination,providers=[],deployment,lookup}){
  const rebuild=mode==='rebuild';
  const creating=mode==='collect' || rebuild;
  if(rebuild)check(!deployment && !providers.length);
  check(hash(root) && (creating || mode==='verify') && source &&
    (creating?destination && (rebuild || providers.length>0 && providers.length<=4):!destination && !providers.length));
  const sources=providers.map(endpoint);
  check(new Set(providers.map(p=>new URL(p).origin)).size===providers.length);
  const dir=mkdtempSync(join(tmpdir(),'caw-proof-'));
  try{
    const files={};
    for(const [name,limit] of Object.entries(limits)){
      files[name]=bounded(join(source,name),limit*mib);
      save(dir,name,files[name]);
    }
    const recordBytes=deployment?bounded(deployment,32768):null;
    const context=await prepare({root,dir,files,recordBytes,lookup});
    const name=deployment?'funded-reads.json':'beacon-reads.json';
    if(rebuild){
      // The Go helper is a replaceable proof source. Its output gets the
      // same strict validation as an external response at both replay roots.
      const proofs=go('../portable/witness.go',[dir]);
      check(Array.isArray(proofs) && proofs.length===2);
      sources.push((method,params)=>{
        check(method==='eth_getProof');
        return proofs[params[2].blockHash===context.execution.ParentHash?0:1];
      });
    }
    const packet=creating?await collect(context,sources):null;
    const body=packet?Buffer.from(packet.body):bounded(join(source,name),mib);
    const rows=json(body);
    const checked=packet?packet.result:await recheck(context,rows);
    let details;
    if(deployment){
      // Require compatibility with the frozen reader, including a second
      // execution from this exact byte snapshot. No merge across providers.
      save(dir,name,body);
      save(dir,'independent-record.json',recordBytes);
      const verified=await recoverFromArchives(root,lookup,[dir],join(dir,'independent-record.json'));
      check(verified.funded?.txHash===checked.txHash);
      details=accountSummary(verified.funded);
    }else details=checked;
    if(creating){
      // Publish only a complete proof set. A partial write has no reads file
      // or fails validation. Never replace existing evidence or copy extras.
      mkdirSync(destination,{mode:0o700});
      for(const [key,value] of Object.entries(files))save(destination,key,value);
      save(destination,name,body);
    }
    const {tip,execution}=context;
    return {scope:deployment?'HISTORICAL_FUNDED':'HISTORICAL_BEACON_CONTROL',mode,
      block:tip.executionBlock,blockHash:tip.executionHash,receiptsReplayed:execution.Transactions,
      trustedRoot:root,initialTrustEstablished:false,finalizedSlot:tip.finalizedSlot,
      reads:rows.length,transcriptSha256:sha(body),attempts:packet?.attempts??[],
      freshAuthority:false,publicCawDeploymentVerified:false,signingEnabled:false,deploymentEnabled:false,
      limits:'Historical evidence relative to your starting root. No current permission, payment or deployment approval.',
      details};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

async function main([mode,kind,root,source,...args]){
  check(kind==='funded' || kind==='beacon');
  let deployment,lookup;
  if(kind==='funded'){
    deployment=args.shift();
    check(deployment);
    const chunks=[];
    let size=0;
    for await(const chunk of process.stdin){
      check((size+=chunk.length)<=1024);
      chunks.push(chunk);
    }
    lookup=json(Buffer.concat(chunks));
  }
  const destination=mode==='collect' || mode==='rebuild'?args.shift():undefined;
  const report=await archive({mode,root,source,destination,providers:args,deployment,lookup});
  console.log(JSON.stringify(report,null,2));
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  main(process.argv.slice(2)).catch(()=>{
    console.error('INCOMPLETE. No verified result. Check the root, record, archive and selected sources. Do not resend.');
    process.exitCode=1;
  });
}
