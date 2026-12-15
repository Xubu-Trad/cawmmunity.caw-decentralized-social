// Only locally reconstructed reads are dispatched. Never forward archive rows.
import {createRequire} from 'node:module';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {read} from '../../observer/transport.mjs';
import {beaconState,proveSlots,word} from '../../observer/state.mjs';
import {consumeProofs} from '../recovery/recover.mjs';
import {bindFunded} from '../recovery/funded.mjs';

const {id,getAddress,ZeroAddress}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const beacon='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const check=v=>{if(!v)throw Error('Incomplete state evidence');};
const hash=v=>typeof v==='string' && /^0x[0-9a-f]{64}$/.test(v);
const selectors=names=>names.map(name=>id(name+'(uint256)').slice(0,10));
const registry=selectors(['authority','usernameOf']);
const ledger=selectors(['credit','stake','directEarned','stakingEarned']);
const exact=(x,names)=>x && Object.keys(x).length===names.length && names.every(k=>Object.hasOwn(x,k));

// The user chooses every destination. No default service, auto-discovery,
// URL in an archive, key, path, redirect, cookie, or ambient wallet.
export function endpoint(input){
  check(typeof input==='string' && input.length<=300);
  const url=new URL(input);
  check(input===url.origin || input===url.origin+'/');
  check(url.protocol==='https:' || (url.protocol==='http:' &&
    ['127.0.0.1','[::1]'].includes(url.hostname) && url.port));
  let id=0;
  return async(method,params)=>{
    check(['eth_getProof','eth_call','eth_getCode'].includes(method));
    const n=++id;
    const reply=await read(url.href,{method,params,id:n,jsonrpc:'2.0'});
    check(exact(reply,['id','jsonrpc','result']) && reply.id===n && reply.jsonrpc==='2.0' &&
      reply.result!==null);
    return reply.result;
  };
}

function scope({execution,record}){
  const {Hash,ParentHash}=execution;
  check(hash(Hash) && hash(ParentHash) && Hash!==ParentHash);
  const allowed=new Map();
  for(const role of record?['TestCaw','FundedWallet','CawUsernameRegistration','FundedNames']:['beacon']){
    const address=getAddress(record?record.contracts[role].address:beacon);
    check(!allowed.has(address) && address!==ZeroAddress);
    allowed.set(address,role);
  }
  return (method,params)=>{
    check(Array.isArray(params));
    const at=params.at(-1);
    check(exact(at,['blockHash','requireCanonical']) && at.requireCanonical===true &&
      (at.blockHash===Hash || at.blockHash===ParentHash));
    const role=allowed.get(getAddress(method==='eth_call'?params[0].to:params[0]));
    check(role);
    if(method==='eth_getProof'){
      const keys=params[1];
      check(params.length===3 && Array.isArray(keys) && keys.length>0 && keys.length<=8 &&
        keys.every(hash) && new Set(keys).size===keys.length);
      return;
    }
    check(record && params.length===2);
    if(method==='eth_getCode')return;
    check(method==='eth_call' && exact(params[0],['to','data']));
    const {data}=params[0];
    const calls=role==='CawUsernameRegistration'?registry:role==='FundedNames'?ledger:[];
    check(typeof data==='string' && /^0x[0-9a-f]{72}$/.test(data) && calls.includes(data.slice(0,10)));
  };
}

// Same transport, canonical block restrictions and offline transcript as
// the funded path. Only the two EIP-4788 ring entries are used as controls.
async function control({tip,execution},rpc){
  check(tip.executionHash===execution.Hash && tip.stateRoot===execution.StateRoot &&
    tip.executionBlock===execution.Block);
  const i=tip.executionTime%8191;
  const keys=[word(i),word(i+8191)];
  const get=await proveSlots({executionHash:execution.ParentHash,stateRoot:execution.ParentState},
    rpc,beacon,code,keys);
  check(get(keys[0])<BigInt(tip.executionTime));
  const after=await beaconState({...tip,localAnvil:false},rpc);
  return {previousTime:Number(get(keys[0])),previousRoot:word(get(keys[1])),...after};
}

function run(context,rpc){
  if(context.record)return bindFunded({...context,rpc});
  return control(context,rpc);
}

export async function recheck(context,rows){
  return consumeProofs(rows,rpc=>run(context,rpc));
}

// Every source must carry the full check alone. Reserve row positions
// before the five concurrent getter requests can finish out of order.
async function recordFrom(context,provider){
  const allow=scope(context);
  const rows=[],pending=[];
  let size=2;
  const deadline=performance.now()+120000;
  const queries=new Map();
  function query(method,params){
    check(performance.now()<deadline && rows.length<512);
    allow(method,params);
    const key=JSON.stringify([method,params]);
    const row={request:JSON.parse(key)};
    if(rows.length)size++;
    rows.push(row);
    if(!queries.has(key))queries.set(key,Promise.resolve().then(()=>provider(method,structuredClone(params))));
    const task=queries.get(key).then(value=>{
      if(method!=='eth_getProof')check(typeof value==='string' && /^0x(?:[0-9a-f]{2})+$/.test(value));
      row.response=value;
      size+=Buffer.byteLength(JSON.stringify(row));
      check(size<=1048576);
      return value;
    });
    pending.push(task);
    return task;
  }
  try{
    await run(context,query);
  }finally{
    await Promise.allSettled(pending);
  }
  const body=JSON.stringify(rows);
  const result=await recheck(context,parseBoundedJson(body));
  return {body,result,count:rows.length,requests:queries.size};
}

export async function collect(context,providers){
  check(Array.isArray(providers) && providers.length>=1 && providers.length<=4 &&
    providers.every(p=>typeof p==='function'));
  const attempts=[];
  for(const provider of providers){
    try{
      const result=await recordFrom(context,provider);
      return {...result,attempts:[...attempts,'PASS_WITHIN_SCOPE']};
    }catch{attempts.push('INCOMPLETE');}
  }
  throw Error('INCOMPLETE. No source independently satisfied all reads.');
}
