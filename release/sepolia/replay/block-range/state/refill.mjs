// Bounded local holdings recovery. No builder DB, frame, publication, author
// key or remote endpoint. This does not select or authenticate a checkpoint.
import {createHash} from 'node:crypto';
import {lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {read} from '../../../observer/transport.mjs';
import {storeLocation,file,install} from '../logbook/private-files.mjs';
import {ordinary} from './pieces.mjs';
import {chain,data,need,tuple} from './trie.mjs';
import {input,privateResult,selection} from './state.mjs';
import {verifyRoles} from './read.mjs';
import {fromProofs} from './account.mjs';
import {start,repair} from './plan.mjs';
import {combine} from './combine.mjs';

const encode=v=>Buffer.from(JSON.stringify(v)+'\n');
const decode=(b,max)=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(b),max);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const q=n=>'0x'+n.toString(16);
const maxProof=192*1024, maxHeader=8192;

function validate(options){
  const {point,end,tip,binding,roles,name,compact}=options;
  need(Number.isSafeInteger(point)&&Number.isSafeInteger(end)&&point>=5&&point<=end&&end<=4096,'height');
  data(tip,32);
  verifyRoles(roles,binding);
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name)&&typeof compact==='boolean','selection');
  // Scope reusable across names, but never across different external pins.
  // File keys derive from the *locally regenerated* request, never a remote URL.
  return Buffer.from(digest(['holdings-refill-v1',point,end,tip,binding])+'\n');
}

export class Gap extends Error{
  constructor(part){super('missing '+part);this.part=part}
}

function archive(endpoint){
  need(typeof endpoint==='string'&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(endpoint)&&
    new URL(endpoint).origin===endpoint,'local archive only');
  let profile;
  const metrics={accepted:0,invalid:0,unavailable:0};
  async function rpc(request){
    const answer=await read(endpoint,request);
    need(answer?.jsonrpc==='2.0'&&answer.id===request.id&&answer.result!=null&&Object.keys(answer).length===3,'reply');
    return answer.result;
  }
  return {metrics,query:async request=>{
    // Lazy so an already complete cache reopens even if every source is down.
    // The id is a routing sanity check, never proof of which fork is correct.
    profile??=rpc({method:'eth_chainId',id:1,jsonrpc:'2.0',params:[]}).then(x=>x==='0xaa36a7',()=>false);
    need(await profile,'chain');
    return rpc(request);
  }};
}

async function walk(dir,options,sources){
  const {point,end,tip,roles}=options;
  const counters={disk:0,network:sources.map(s=>s.metrics)};
  const expiry=performance.now()+240000;
  const offline=!sources.length;
  async function obtain(key,request,check,part,limit){
    const path=join(dir,key);
    if(lstatSync(path,{throwIfNoEntry:false})){
      const b=file(path);
      need(b.length<=limit,'cache bytes');
      const canonical=check(decode(b,limit),true);
      need(encode(canonical).equals(b),'cache differs');
      counters.disk++;
      return canonical;
    }
    for(const source of sources){
      need(performance.now()<expiry,'resume later');
      let value,valid,bytes;
      try{value=await source.query(request)}
      catch{source.metrics.unavailable++;continue}
      try{
        valid=check(value,false);
        bytes=encode(valid);
        need(bytes.length<=limit,'reply size');
      }catch{source.metrics.invalid++;continue}
      // Never treat a local I/O error as evidence of server unavailability.
      install(dir,key,bytes);
      source.metrics.accepted++;
      return valid;
    }
    throw new Gap(part);
  }

  let expected=tip,stateRoot,total=0;
  const parts=[];
  for(let h=end;h>=point;h--){
    const request={jsonrpc:'2.0',id:h,method:'eth_getBlockByNumber',params:[q(h),false]};
    const header=await obtain('header-'+h+'.json',request,(row,disk)=>{
      if(!disk)need(row&&row.number===q(h)&&row.hash===expected,'header');
      const fields=disk?row:ordinary(row);
      // The hash *and* height come from the reader. Only keep consumed fields.
      stateRoot=chain([fields],h,h,expected);
      return fields;
    },'header',maxHeader);
    expected=header[0];
    const part=encode(['header',header]);
    need((total+=part.length)<=8388608,'header budget');
    parts.push(part);
  }
  const headers=[Buffer.concat(parts)];
  const programs=new Map(roles);
  const files=[];
  let requests=start(headers,roles,options,{compact:options.compact});
  let rounds=0,successes=0;
  while(requests.length){
    need(++rounds<=3&&files.length+requests.length<=20,'request bound');
    let gaps=0;
    for(const request of requests){
      const [address,storageKeys,block]=request.params;
      need(request.method==='eth_getProof'&&tuple(request.params,3)&&programs.has(address)&&
        block.requireCanonical===true&&storageKeys.length>0&&storageKeys.length<=16,'query');
      const key='storage-'+digest(request.params)+'.json';
      try{
        const reply=await obtain(key,request,proof=>{
          const claim=inspectEthereumStateProof(proof,{address,stateRoot,storageKeys});
          need(claim.proofVerified&&claim.accountExists&&claim.codeHash===programs.get(address),'program');
          return proof;
        },'storage proof',maxProof);
        files.push(encode(reply));
        successes++;
      }catch(e){
        if(!(e instanceof Gap)||offline)throw e;
        // Keep independently verifiable siblings before stopping this round.
        gaps++;
      }
    }
    if(gaps)throw new Gap('storage proof');
    requests=repair(headers,roles,files,options);
  }
  const view=fromProofs(headers,roles,files,options);
  const packed=combine(headers,roles,files,options);
  const checked=fromProofs(headers,roles,[packed.bytes],options);
  need(JSON.stringify(view)===JSON.stringify(checked)&&view.status==='INCOMPLETE_HISTORY','holdings mismatch');
  return {view,proofs:packed.bytes,summary:{...counters,headers:parts.length,rounds,
    records:successes,paths:packed.summary.storagePaths,packedBytes:packed.bytes.length,
    status:view.status,publicationsRead:false,independenceEstablished:false,tipAuthenticated:false}};
}

// Read all evidence from disk again, regenerating each request in order.
// A completion marker or cached report can never replace a proof.
export async function offline(path,options){
  const copy=structuredClone(options);
  return walk(storeLocation(path,validate(copy)),copy,[]);
}
export async function refill(path,options,endpoints){
  need(Array.isArray(endpoints)&&endpoints.length>=1&&endpoints.length<=3&&
    new Set(endpoints).size===endpoints.length,'one to three archives');
  need(!process.execArgv.includes('--use-env-proxy')&&process.env.NODE_USE_ENV_PROXY!=='1'&&
    !process.env.NODE_OPTIONS?.includes('--use-env-proxy'),'use direct loopback');
  const copy=structuredClone(options),scope=validate(copy);
  const sources=endpoints.map(archive);
  const collected=await walk(storeLocation(path,scope,true),copy,sources);
  const reopened=await offline(path,copy);
  need(collected.proofs.equals(reopened.proofs)&&
    JSON.stringify(collected.view)===JSON.stringify(reopened.view),'offline mismatch');
  return {...collected.summary,reopenedFromDisk:true};
}

export async function main(argv){
  const [mode,path,strategy,p,n,tip,binding,roleFile,...endpoints]=argv;
  need(['--collect','--offline','--pack'].includes(mode)&&['start','compact'].includes(strategy)&&
    [p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v))&&roleFile,'arguments');
  const roles=decode(input(roleFile),2048);
  const opts={point:Number(p),end:Number(n),tip,binding,roles,name:selection(),compact:strategy==='compact'};
  if(mode==='--collect'){
    console.log(JSON.stringify(await refill(path,opts,endpoints),null,2));
    return;
  }
  need(!process.stdout.isTTY&&endpoints.length===0,'offline only with private redirect');
  const data=await offline(path,opts);
  if(mode==='--pack')process.stdout.write(data.proofs);
  else privateResult(data.view);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{await main(process.argv.slice(2))}
  catch(e){
    console.error('INCOMPLETE. '+(e instanceof Gap?
      'Missing verified '+e.part+'. Re-run --collect with the same pins and directory and a suitable archive.':
      'Check independent pins, private POSIX directory, local archive and input. Use a fresh directory for damaged evidence.'));
    process.exitCode=2;
  }
}
