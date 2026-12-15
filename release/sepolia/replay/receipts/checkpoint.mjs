// Read-only Sepolia. The recovery archive supplies neither the policy nor its pin.
// Cross-check the operator's recent root against three independently selected
// execution origins, then verify it under the signed descendant in two ways.
import {execFileSync} from 'node:child_process';
import {X509Certificate} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {request} from 'node:https';
import {join,resolve} from 'node:path';
import {rootCertificates,checkServerIdentity} from 'node:tls';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifyFinality} from '../../observer/finality.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {read} from '../../observer/transport.mjs';
import {source,snapshot} from '../independent/acquire.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {enroll,pinned} from '../onboard/checkpoint.mjs';
import {history} from '../onboard/history.mjs';
import {descendant} from '../diverse/bridge.mjs';
import {sha} from '../diverse/engines.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete Sepolia checkpoint');};
const now=()=>Math.floor(Date.now()/1000);
const time=s=>1655733600+12*s;
const save=(name,obj)=>writeFileSync(name,JSON.stringify(obj)+'\n',{flag:'wx',mode:0o600,flush:true});
const digest=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
const root=s=>typeof s==='string' && /^0x[a-f0-9]{64}$/.test(s) && s!==word(0);
const schema='community.caw/sepolia/independent-head/1';
const shape=(x,names)=>check(Object.keys(x).sort().join()===names.split(' ').sort().join());

export function policy(p,at){
  shape(p,'root slot source prior authorities execution beacon archive');
  shape(p.prior,'root slot source');
  check(Number.isSafeInteger(at) && at<=now());
  for(const x of [p,p.prior])check(root(x.root) && Number.isSafeInteger(x.slot) &&
    x.slot>0 && x.slot%32===0 && time(x.slot)<at);
  // Only the independently supplied recent root can authorize enrollment.
  // The earlier historical comparator must still fit in the beacon ring.
  check(p.slot>p.prior.slot && p.root!==p.prior.root && at-time(p.slot)<=3600 &&
    at-time(p.prior.slot)<8191*12);
  check(Array.isArray(p.authorities) && p.authorities.length===3);
  const origins=[p.source,p.prior.source,p.beacon,p.execution,p.archive];
  for(const a of p.authorities){
    shape(a,'origin spki');
    check(digest(a.spki));
    origins.push(a.origin);
  }
  check(new Set(p.authorities.map(a=>a.spki)).size===3 && new Set(origins.map(source)).size===8);
}

async function rpc({origin,spki},method,params){
  const url=new URL(origin);
  const res=await new Promise((done,fail)=>{
    const req=request(url,{method:'POST',agent:false,ca:rootCertificates,rejectUnauthorized:true,
      minVersion:'TLSv1.2',signal:AbortSignal.timeout(18000),
      headers:{'content-type':'application/json',accept:'application/json','cache-control':'no-store'},
      checkServerIdentity(host,cert){
        const e=checkServerIdentity(host,cert);
        if(e)return e;
        const key=new X509Certificate(cert.raw).publicKey.export({type:'spki',format:'der'});
        if(host!==url.hostname || sha(key)!==spki)return Error('Unexpected TLS identity');
      }},done);
    req.on('error',fail);
    req.end(JSON.stringify({jsonrpc:'2.0',id:1,method,params}));
  });
  try{
    const cert=res.socket.getPeerX509Certificate();
    check(res.socket.authorized && sha(cert.publicKey.export({type:'spki',format:'der'}))===spki &&
      res.statusCode===200 && !res.headers['content-encoding']);
    const parts=[];
    let size=0;
    for await(const part of res){
      check((size+=part.length)<=1048576);
      parts.push(part);
    }
    check(res.complete);
    const x=decode(Buffer.concat(parts));
    shape(x,'id jsonrpc result');
    check(x.jsonrpc==='2.0' && x.id===1 && x.result);
    return x.result;
  }finally{res.destroy();}
}

export async function heads(p){
  return Promise.all(p.authorities.map(async a=>{
    const chain=await rpc(a,'eth_chainId',[]);
    check(chain==='0xaa36a7');
    const {transactions,withdrawals,uncles,size,totalDifficulty,...header}=
      await rpc(a,'eth_getBlockByNumber',['finalized',false]);
    return {origin:a.origin,chain,header};
  }));
}

export function agree(p,rows,at){
  policy(p,at);
  check(Array.isArray(rows) && rows.length===3);
  let hash;
  for(const [i,item] of rows.entries()){
    shape(item,'origin chain header');
    check(item.origin===p.authorities[i].origin && item.chain==='0xaa36a7');
    const tip=verifySepoliaHeader(item.header,{now:at,hash,maxAgeSeconds:3600,maxFutureSeconds:0});
    check(tip.profile==='amsterdam-23' && tip.timestamp>=time(p.slot+1));
    hash=tip.hash;
  }
  return rows[0].header;
}

// EIP-4788 records the *parent* root at the child timestamp. Check both
// timestamps as well as both roots to rule out circular-buffer reuse.
export async function roots(p,header,fetch){
  const pairs=[p,p.prior].map(x=>{
    const ts=time(x.slot+1),i=ts%8191;
    return {ts,stamp:word(i),key:word(i+8191),expected:x.root};
  });
  const keys=pairs.flatMap(x=>[x.stamp,x.key]);
  check(new Set(keys).size===4);
  const value=await proveSlots({executionHash:header.hash,stateRoot:header.stateRoot},fetch,
    '0x000f3df6d732807ef1319fb7b8bb8522d0beac02',
    '0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c',keys);
  for(const x of pairs)check(value(x.stamp)===BigInt(x.ts) && word(value(x.key))===x.expected);
}

const recordFiles=['receipt.json','link.json','bridge/link.json','bridge/finality.json'];
const inventory=dir=>Object.fromEntries(recordFiles.map(n=>[n,sha(snapshot(join(dir,n)))]));

export async function authenticate({policyFile,dir,pin,periods}){
  const raw=snapshot(join(dir,'checkpoint.json'));
  check(digest(pin) && sha(raw)===pin);
  const obs=decode(raw);
  shape(obs,'schema at policySha256 rows proof files');
  const policyBytes=snapshot(policyFile,8192);
  check(obs.schema===schema && obs.policySha256===sha(policyBytes));
  const p=decode(policyBytes);
  const header=agree(p,obs.rows,obs.at);
  await roots(p,header,()=>obs.proof);
  // Both the Go rotation walk and the second committee reader must consume
  // the same signed bytes, even if a backup is being replaced during recovery.
  shape(obs.files,recordFiles.join(' '));
  const work=mkdtempSync(join(tmpdir(),'caw-continuity-'));
  try{
    mkdirSync(join(work,'bridge'),{mode:0o700});
    for(const name of recordFiles){
      const bytes=snapshot(join(dir,name));
      check(sha(bytes)===obs.files[name]);
      writeFileSync(join(work,name),bytes,{flag:'wx',mode:0o600});
    }
    const verified=await frozen(p,work,periods,obs,header,pin);
    // materialize() and restore() re-pin both originals before each use.
    return {...verified,file:join(dir,'link.json'),receipt:join(dir,'receipt.json')};
  }finally{rmSync(work,{recursive:true,force:true});}
}

async function frozen(p,dir,periods,obs,header,pin){
  const files=obs.files;
  const file=join(dir,'link.json'),receipt=join(dir,'receipt.json'),fingerprint=files['receipt.json'];
  const when=decode(snapshot(receipt,2048)).when;
  const bridge=join(dir,'bridge'),finality=join(bridge,'finality.json');
  const proof=decode(snapshot(finality));
  check(obs.at<=proof.at && proof.at<=when && when-obs.at<=180 && proof.execution.hash===header.hash);
  return pinned(file,receipt,fingerprint,async(link,mode,frozen)=>{
    check(mode==='node' && link.beacon===p.root && link.checkpoint===p.slot);
    const chain=await history(periods,finality,join(bridge,'link.json'));
    const child=await descendant({...link,file:frozen},chain,bridge);
    check(child.hash===header.hash && child.block===Number(header.number) &&
      child.slot===Number(header.slotNumber)+1 && child.path.at(-1)===link.route[0]+2);
    return {fingerprint,report:{scope:'HISTORICAL_SEPOLIA',checkpoint:p.slot,beacon:p.root,
      priorSlot:p.prior.slot,priorRoot:p.prior.root,policySha256:obs.policySha256,observationSha256:pin,
      executionOrigins:obs.rows.map(r=>r.origin),beaconStorageVerified:true,route:link.route,
      startingRoot:link.startingRoot,blocks:link.blocks,committeeRotations:chain.Rotations,
      minimumParticipants:chain.MinParticipants,descendant:child,operatorIndependenceEstablished:false,
      offlineTlsProof:false,freshTrustFromHistoricalData:false,signingEnabled:false}};
  });
}

async function collect(policyFile,dir,periods,...targets){
  const bytes=snapshot(policyFile,8192),p=decode(bytes);
  policy(p,now());
  check(targets.length>=3 && targets.length<=6 && targets.every(n=>/^[1-9][0-9]{0,14}$/.test(n)));
  const rows=await heads(p);
  const at=now(),header=agree(p,rows,at);
  const obs={schema,at,policySha256:sha(bytes),rows};
  await roots(p,header,async(method,params)=>{
    const x=await read(p.execution,{jsonrpc:'2.0',id:1,method,params});
    shape(x,'id jsonrpc result');
    check(x.jsonrpc==='2.0' && x.id===1);
    return obs.proof=x.result;
  });
  const api=p.beacon+'/eth/v1/beacon/light_client/';
  const update=await read(api+'finality_update');
  check(update.data.finalized_header.execution_block_hash===header.hash &&
    Number(update.data.finalized_header.beacon.slot)===Number(header.slotNumber)+1);
  const bootstrap=await read(api+'bootstrap/'+p.root);
  const proof={at:now(),update,execution:header};
  const bridge=join(dir,'bridge');
  mkdirSync(dir,{mode:0o700});
  mkdirSync(bridge,{mode:0o700});
  const walk=async(beacon,execution,folder,args)=>{
    const path=join(folder,'link.json');
    execFileSync(process.execPath,[fileURLToPath(new URL('../independent/anchor.mjs',import.meta.url)),
      'collect',beacon,execution,path,p.beacon,p.execution,...args],{
      timeout:90000,maxBuffer:1048576,stdio:['ignore','pipe','pipe']});
    return verifyLink(beacon,execution,path);
  };
  const link=await walk(p.root,bootstrap.data.header.execution_block_hash,dir,targets);
  check(link.checkpoint===p.slot);
  const child=link.route[0]+2;
  const tip=verifyFinality(p.root,{bootstrap,...proof},proof.at);
  await walk(tip.finalizedBeaconRoot,tip.executionHash,bridge,[p.slot,child,child+1].map(String));
  save(join(bridge,'finality.json'),proof);
  check(now()-at<=180);
  await enroll(join(dir,'link.json'),p.root,join(dir,'receipt.json'),'node');
  obs.files=inventory(dir);
  save(join(dir,'checkpoint.json'),obs);
  const pin=sha(snapshot(join(dir,'checkpoint.json')));
  return authenticate({policyFile,dir,periods,pin});
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,policyFile,dir,periods,...rest]=process.argv.slice(2);
    check(mode==='--online' || (mode==='verify' && rest.length===1));
    const result=mode==='--online'?await collect(policyFile,dir,periods,...rest):
      await authenticate({policyFile,dir,periods,pin:rest[0]});
    console.log(JSON.stringify(result.report,null,2));
  }catch{
    console.error('INCOMPLETE. Check the separate policy, source pins, finalized heads, history and clock. Discard partial output.');
    process.exitCode=1;
  }
}
