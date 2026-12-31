// Explicitly selected local beacon client. No discovery, redirects, provider URLs,
// credentials, authorizations, JSON-RPC writes or automatic fallback to an archive.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {readHeader,clock as choose,fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {clock,stamp,timely,open,store,encode} from './collect.mjs';
import {verifyOrigin} from './follow.mjs';
import {run} from './bind.mjs';

const schema='caw/sepolia/operator-observation/1';
const genesis={genesis_time:'1655733600',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078',
  genesis_fork_version:'0x90000069'};
const local='127.0.0.1';
export function synced(row,now){
  const d=row?.data;
  assert(fields(d,'head_slot sync_distance is_syncing is_optimistic el_offline')&&
    d.is_syncing===false&&d.sync_distance==='0'&&d.el_offline===false&&d.is_optimistic===false,
    'local consensus or execution client is behind');
  assert(typeof d.head_slot==='string'&&/^[1-9][0-9]{0,11}$/.test(d.head_slot),'head slot');
  const n=Number(d.head_slot);
  assert(stamp(n)<=now&&now-stamp(n)<=96,'local head age');
  return n;
}

// Status and headers recorded on each side of the lookup must agree. Neither
// a synced flag nor a header signature is treated as proof of consensus.
export function inspect(record,now,historical=false){
  assert(fields(record,'schema network began at chain before after first last selected')&&
    record.schema===schema&&record.network===11155111,'observation schema');
  const {chain,began,at,before,after,first,last,selected}=record;
  assert(Number.isSafeInteger(began)&&Number.isSafeInteger(at)&&Number.isSafeInteger(now)&&
    began<=at&&at-began<=45&&at<=now,'sampling time');
  assert.deepEqual(chain,{data:genesis},'wrong genesis');
  const early=synced(before,at),late=synced(after,at);
  const tip=readHeader(first),repeat=readHeader(last),start=readHeader(selected);
  assert(early>=tip.slot&&late>=early&&tip.root===repeat.root&&
    tip.slot===repeat.slot&&tip.slot%32===0,'changing finality or head');
  assert(start.slot===choose(tip,began)&&start.slot+64===tip.slot,'local lookback');
  timely(start.slot,at,historical?at:now);
  return {start,tip};
}

export async function collect(port){
  assert(typeof port==='string'&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535,
    'specify the local beacon API port');
  const began=clock(),agent=new Agent({keepAlive:false,proxyEnv:{}});
  async function get(path){
    const res=await new Promise((accept,reject)=>{
      const req=request({host:local,port:+port,path:'/eth/v1/'+path,agent,method:'GET',
        signal:AbortSignal.timeout(6000),headers:{accept:'application/json','accept-encoding':'identity',
          'cache-control':'no-store'}},accept);
      req.on('error',reject);req.end();
    });
    try{
      assert(res.socket.remoteAddress===local&&res.statusCode===200&&
        /^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')&&
        (res.headers['content-encoding']??'identity')==='identity','local HTTP response');
      let size=0;const chunks=[];
      for await(const part of res){size+=part.length;assert(size<=8192,'local response bound');chunks.push(part)}
      assert(res.complete,'partial local response');
      return decode(Buffer.concat(chunks));
    }finally{res.destroy()}
  }
  try{
    const chain=await get('beacon/genesis');
    assert.deepEqual(chain,{data:genesis},'wrong genesis');
    const before=await get('node/syncing');
    synced(before,clock());
    const first=await get('beacon/headers/finalized');
    const slot=choose(readHeader(first),began);
    const selected=await get('beacon/headers/'+slot);
    const last=await get('beacon/headers/finalized');
    const after=await get('node/syncing');
    const record={schema,network:11155111,began,at:clock(),chain,before,after,first,last,selected};
    inspect(record,clock());
    return record;
  }finally{agent.destroy()}
}

export async function cross(record,origin,point,short,now,historical){
  const {start,tip}=inspect(record,now,historical);
  assert(record.at<=origin.began&&origin.began-record.at<=120&&origin.at===point.at&&
    start.root===point.root&&start.slot===point.slot&&tip.slot===point.finalized,
    'local anchor and subsequent observation differ');
  const exact=await verifyOrigin(point,short,now,historical);
  assert(exact.signedSlot===tip.slot&&exact.signedRoot===tip.root&&exact.height===point.height&&
    exact.head===point.hash,'require exact local finalized head and signed execution');
  return {localAnchorMatches:true,localFinalizedHeaderMatches:true,localSignedSlot:tip.slot,
    localSignedRoot:tip.root};
}

// Accept only a signed same-height observation of the locally selected tip.
// The long check can end later but still has to prove this block as an ancestor.
export async function compare(argv){
  const [mode,file,pin,first,early,...args]=argv;
  assert(mode==='current'||mode==='historical','mode');
  const archive=mode==='historical';
  const record=open(file,pin,65536),{start}=inspect(record,clock(),archive);
  const origin=open(args[2],args[3]);
  const short=open(first,early);
  const result=await run([mode,...args.slice(0,10),String(start.slot),start.root,...args.slice(10)]);
  assert(result.callerRootAlsoMatched&&result.network===11155111);
  const localCheck=await cross(record,origin,result.point,short,clock(),archive);
  if(!archive)timely(start.slot,result.point.at,clock());
  return {schema:'caw/sepolia/operator-comparison/1',scope:result.scope,
    observation:pin,earlyProof:early,...localCheck,checked:result,
    nodeOwnershipProved:false,independentOperationProved:false,initialTrustEstablished:false,
    independentCustody:false,publicTransactions:false,signingEnabled:false};
}

export async function main(args){
  if(args[0]!=='--local-beacon')return compare(args);
  assert(args.length===3&&args[2],'local port and fresh private output path required');
  const record=await collect(args[1]),{start,tip}=inspect(record,clock());
  return {scope:'LOCAL_OBSERVATION_ONLY',slot:start.slot,root:start.root,finalized:tip.slot,
    fileSha256:store(args[2],encode(record)),initialTrustEstablished:false,independentOperationProved:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  main(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the local client, finalized roots, timing and outside pins.');
    process.exitCode=2;
  });
