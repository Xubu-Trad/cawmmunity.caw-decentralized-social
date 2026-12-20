// A deliberately bounded, read-only control for a past Sepolia pilot.
// No historical target hash or precomputed account answers are operands.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {read} from '../../observer/transport.mjs';
import {publicReader} from '../../pilot/funding.mjs';
import {bridge} from './bridge.mjs';
import {walk,check} from './by-height.mjs';
import {persist,directory} from '../archive-recovery/rebuild.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';

export const earlier=12342872;
export const later=12373674;
export const pair='d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7';
export const sources=Object.freeze(['panda','thirdweb']);
const allow=new Set(['eth_chainId','eth_getBlockByHash','eth_getProof']);
const genesis=1655733600;
const archive='https://sepolia.rpc.thirdweb.com';
const sha=b=>createHash('sha256').update(b).digest('hex');
const encode=value=>Buffer.from(JSON.stringify(value)+'\n');
const has=f=>!!lstatSync(f,{throwIfNoEntry:false});
const privateDir=(dir,create)=>{
  directory(dir,create);
  const stat=lstatSync(dir);
  assert(stat.uid===process.getuid()&&(stat.mode&0o077)===0,'private folder');
};
const off={fundedUsernameRecovered:false,independentCustody:false,initialTrustEstablished:false,
  publicTransactions:false,currentBalanceProven:false,signingEnabled:false,spendingApprovedWei:'0'};

export function client(name){
  assert(sources.includes(name),'explicit provider');
  const primary=name==='panda'?publicReader(name):null;
  return async(method,params)=>{
    assert(allow.has(method),'read only');
    await pause(primary?1300:8500);
    if(primary)return primary(method,params);
    const response=await read(archive,{jsonrpc:'2.0',id:1,method,params});
    assert(response.jsonrpc==='2.0'&&response.id===1&&response.result&&
      Object.keys(response).sort().join(',')==='id,jsonrpc,result','RPC reply');
    return response.result;
  };
}

// Store candidate RPC results by the exact request. They never bypass the
// same header, history and account checks applied to a fresh response.
export function resumeReader(dir,provider,readOne,counts){
  assert(sources.includes(provider));
  return async(method,params)=>{
    assert(allow.has(method),'only public reads');
    const pin=sha(encode([pair,provider,method,params]));
    const path=join(dir,pin+'.json');
    if(has(path)){
      const cached=decode(snapshot(path,2<<20));
      assert.equal(cached.request,pin,'wrong retained request');
      counts.retained++;
      return cached.response;
    }
    const response=await readOne(method,params);
    const bytes=encode({request:pin,response});
    assert(bytes.length<=2<<20,'oversize RPC record');
    persist(path,bytes);
    counts.fetched++;
    return response;
  };
}

export async function collectOne(start,height,readOne){
  const headers=[],history=[],accounts=[];
  assert.equal(await readOne('eth_chainId',[]),'0xaa36a7','chain');
  const answer=await walk(start,height,async hash=>{
    const {size,uncles,totalDifficulty,transactions,withdrawals,...header}=
      await readOne('eth_getBlockByHash',[hash,false]);
    headers.push(header);
    return header;
  },async(method,params)=>{
    const proof=await readOne(method,params);
    history.push(proof);
    return proof;
  },async(blockHash,to)=>{
    const proof=await readOne('eth_getProof',[to,[],{blockHash,requireCanonical:true}]);
    accounts.push(proof);
    return proof;
  });
  const packet={schema:answer.schema,network:answer.network,checkpoint:answer.checkpoint,height,
    headers,history,accounts};
  const bytes=encode(packet);
  assert(bytes.length<=2*1024*1024,'record too large');
  return {answer,bytes};
}

async function capture([mode,fresh,...args]){
  assert(['--online','--resume'].includes(mode)&&fresh&&args[0]==='verify','explicit historical collection');
  const verified=await bridge(args);
  const live=verified.latest;
  assert(verified.paired&&verified.checkpoints===7&&live.readersAgree&&live.checkpoint===pair&&
    live.slot===11833600&&live.height===later&&verified.network===11155111&&
    verified.scope==='HISTORICAL_ONLY','known pair only');
  const start={fingerprint:live.checkpoint,checkpoint:live.slot,network:verified.network,
    parentHash:live.header,execution:live.height,verifiedAncestry:verified.headersAndStorageRechecked,
    signaturesAgree:live.readersAgree};
  const records=[];
  const counts={retained:0,fetched:0,complete:0};
  fresh=resolve(fresh);
  if(mode==='--online')mkdirSync(fresh,{mode:0o700});
  privateDir(fresh,false);
  const cache=join(fresh,'parts');
  assert(!has(join(fresh,'candidates.json')),'already collected');
  privateDir(cache,true);
  for(const h of [earlier,later]){
    let prior;
    for(const source of sources){
      const file=source+'-'+h+'.json',path=join(fresh,file);
      const retained=has(path);
      console.error(retained?'Rechecking':'Requesting',source,h);
      const result=retained?{bytes:snapshot(path,2<<20)}:
        await collectOne(start,h,resumeReader(cache,source,client(source),counts));
      const {bytes}=result;
      const answer=await check(start,h,decode(bytes));
      if(retained)counts.complete++;
      else assert.deepEqual(answer,result.answer);
      if(prior)assert.deepEqual(answer,prior,'different account answers');
      else prior=answer;
      if(h===later)assert(answer.stateRoot===live.stateRoot&&answer.timestamp===genesis+12*(live.slot-1));
      if(!retained)persist(path,bytes);
      records.push({file,sha256:sha(bytes),bytes:bytes.length,history:answer.historyProofs,accounts:4});
    }
  }
  const summary={schema:'caw/sepolia/paired-archive-candidates/1',checkpointSlot:live.slot,
    checkpoint:pair,records,counts,crossChecksRequired:true,...off};
  persist(join(fresh,'candidates.json'),encode(summary));
  return summary;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  capture(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error('INCOMPLETE. Check the signed observation and both historical sources.',
      /^Provider returned \d+$/.test(e.message)?e.message:'Retain partial records for explicit --resume.');
    process.exitCode=1;
  });
}
