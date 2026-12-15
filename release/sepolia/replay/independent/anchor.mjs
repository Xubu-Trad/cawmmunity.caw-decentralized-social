// Authenticate a historical Sepolia starting root under separately supplied
// later pins. Never promote a root from a recovery directory to a trust input.
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {startCommittee} from '../../observer/finality.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {read} from '../../observer/transport.mjs';
import {snapshot,source} from './acquire.mjs';

const history='0x0000f90827f1c53a10cb7a02335b175320002935';
const codeHash='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const span=8191,genesis=1655733600;
const key=n=>word(n%span);
const positive=n=>Number.isSafeInteger(n) && n>0;
const hash=h=>typeof h==='string' && /^0x[0-9a-f]{64}$/.test(h) && h!==word(0);
const check=ok=>{if(!ok)throw Error('Incomplete checkpoint link');};
export const decode=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b));

function pins(beacon,execution){
  check(hash(beacon) && hash(execution) && beacon!==execution);
}

// The same deterministic walk drives collection and offline verification.
// A checkpoint commits to its execution parent. Each proven execution state
// yields the previous hop and any requested blocks inside the history window.
async function walk(beacon,execution,plan,fetchHeader,fetchProof){
  pins(beacon,execution);
  const {bootstrap,slot,child,targets}=plan;
  const checkpoint=startCommittee(beacon,bootstrap).base;
  check(bootstrap.data.header.execution_block_hash===execution && checkpoint%32===0);
  check(positive(slot) && slot%32===0 && slot<checkpoint && positive(child) &&
    Array.isArray(targets) && targets.length>0 && targets.length<=4 &&
    new Set(targets).size===targets.length && targets.every(n=>positive(n) && n>child));
  const now=Math.floor(Date.now()/1000);
  const blocks={},route=[];
  let expectedHash=execution,expectedHeight,previousTime=genesis+12*checkpoint;
  for(let i=0;i<=4;i++){
    const header=await fetchHeader(expectedHash,i);
    const current=verifySepoliaHeader(header,{hash:expectedHash,number:expectedHeight,
      now,maxAgeSeconds:now,maxFutureSeconds:0});
    const {number:n,timestamp}=current;
    check(timestamp<previousTime && n>=child);
    if(i===0)check(n>child && n-child<=4*span && targets.every(t=>t<n) &&
      timestamp===previousTime-12);
    route.push(n);
    if(n===child){
      // EIP-4788. Require the exact adjacent slot, then later re-hash the
      // older beacon header at that slot in verifyFinality.
      check(timestamp===genesis+12*(slot+1) && hash(header.parentBeaconBlockRoot) &&
        targets.every(t=>hash(blocks[t])));
      return {scope:'HISTORICAL_SEPOLIA',chainId:11155111,beacon,execution,checkpoint,
        route,slot,startingRoot:header.parentBeaconBlockRoot,blocks,
        historicalLinkVerified:true,initialTrustEstablished:false,signingEnabled:false};
    }
    const next=Math.max(child,n-span);
    const within=targets.filter(t=>t>=next && t<n);
    const keys=[...new Set([next,...within].map(key))];
    const value=await proveSlots({stateRoot:current.stateRoot,executionHash:expectedHash},
      (method,params)=>fetchProof(method,params,i),history,codeHash,keys);
    for(const t of within)blocks[t]=word(value(key(t)));
    expectedHash=word(value(key(next)));
    check(hash(expectedHash));
    expectedHeight=next;
    previousTime=timestamp;
  }
  throw Error('Checkpoint too far away');
}

export async function verifyLink(beacon,execution,file){
  const plan=decode(snapshot(file));
  check(Object.keys(plan).sort().join(',')==='bootstrap,child,headers,proofs,schema,slot,targets' &&
    plan.schema==='caw-sepolia-history/1' && Array.isArray(plan.headers) && Array.isArray(plan.proofs));
  const result=await walk(beacon,execution,plan,(_,i)=>plan.headers[i],(_m,_p,i)=>plan.proofs[i]);
  check(result.route.length===plan.headers.length && plan.headers.length===plan.proofs.length+1);
  return result;
}

async function collect(beacon,execution,output,consensus,rpcOrigin,slot,child,...targets){
  pins(beacon,execution);
  const url=source(rpcOrigin);
  check(url!==source(consensus));
  let id=0;
  const rpc=async(method,params)=>{
    const data=await read(url,{jsonrpc:'2.0',id:++id,method,params});
    check(data.id===id && data.jsonrpc==='2.0' && !data.error && data.result);
    return data.result;
  };
  check(await rpc('eth_chainId',[])==='0xaa36a7');
  const bootstrap=await read(consensus+'/eth/v1/beacon/light_client/bootstrap/'+beacon);
  const plan={schema:'caw-sepolia-history/1',bootstrap,slot:Number(slot),child:Number(child),
    targets:targets.map(Number),headers:[],proofs:[]};
  const result=await walk(beacon,execution,plan,async expected=>{
    const {transactions,withdrawals,uncles,size,totalDifficulty,...header}=
      await rpc('eth_getBlockByHash',[expected,false]);
    plan.headers.push(header);
    return header;
  },async(method,params)=>{
    const proof=await rpc(method,params);
    plan.proofs.push(proof);
    return proof;
  });
  const data=JSON.stringify(plan)+'\n';
  check(Buffer.byteLength(data)<=1048576);
  writeFileSync(output,data,{flag:'wx',mode:0o600});
  return result;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,...args]=process.argv.slice(2);
    check(mode==='collect' || (mode==='verify' && args.length===3));
    console.log(JSON.stringify(await (mode==='verify'?verifyLink:collect)(...args),null,2));
  }catch{
    console.error('INCOMPLETE. Check both external pins, the history link, sources and bounds.');
    process.exitCode=1;
  }
}
