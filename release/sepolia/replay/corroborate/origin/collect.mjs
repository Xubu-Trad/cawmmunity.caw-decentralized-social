// Obtain the starting root without opening a CAW packet or consulting a beacon archive.
// Only this command uses the network. Each host must match the locally chosen policy.
import assert from 'node:assert/strict';
import {createHash,X509Certificate} from 'node:crypto';
import {request} from 'node:https';
import {checkServerIdentity,rootCertificates} from 'node:tls';
import {openSync,closeSync,writeFileSync,fsyncSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {source,snapshot} from '../../independent/acquire.mjs';
import {decode} from '../../independent/anchor.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';

export const hash=b=>createHash('sha256').update(b).digest('hex');
export const encode=value=>Buffer.from(JSON.stringify(value)+'\n');
export const clock=()=>Math.floor(Date.now()/1000);
export const stamp=slot=>1655733600+slot*12;
const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
export const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&s!=='0'.repeat(64);
export const beacon=s=>typeof s==='string'&&s.startsWith('0x')&&digest(s.slice(2));
export function store(path,bytes) {
  const fd=openSync(path,'wx',0o600);
  try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
  return hash(bytes);
}
export function open(path,pin,max=1048576){
  assert(digest(pin),'separate SHA-256 required');
  const bytes=snapshot(path,max);
  assert.equal(hash(bytes),pin,'outside fingerprint');
  return decode(bytes);
}
export function policy(x){
  assert(x.schema==='caw/sepolia/origins/1'&&x.network===11155111&&
    Array.isArray(x.peers)&&x.peers.length===2&&[0,1].includes(x.proof),'two Sepolia origins');
  const [a,b]=x.peers;
  for(const p of x.peers)assert(source(p.origin)&&digest(p.spki),'pinned HTTPS origin');
  assert(a.origin!==b.origin&&a.spki!==b.spki,'distinct origins and public keys');
  return x;
}

async function rpc(peer,method,params){
  const data=await pinned(peer,'',encode({jsonrpc:'2.0',id:1,method,params}));
  assert(data.jsonrpc==='2.0'&&data.id===1&&!Object.hasOwn(data,'error')&&data.result,'RPC result');
  return data.result;
}
export const headerPath=path=>typeof path==='string'&&
  /^\/eth\/v1\/beacon\/headers\/(?:[1-9][0-9]{0,15}|0x[0-9a-f]{64})$/.test(path);
export async function pinned(peer,path,body){
  assert(source(peer.origin)&&digest(peer.spki)&&(body?path==='':headerPath(path)));
  const response=await new Promise((accept,reject)=>{
    const req=request(peer.origin+path,{method:body?'POST':'GET',agent:false,ca:rootCertificates,
      minVersion:'TLSv1.2',rejectUnauthorized:true,signal:AbortSignal.timeout(20000),
      headers:{...(body?{'content-type':'application/json','content-length':body.length}:{}),'cache-control':'no-store'},
      checkServerIdentity(host,cert){
        const error=checkServerIdentity(host,cert);
        if(error)return error;
        if(host!==new URL(peer.origin).hostname||hash(new X509Certificate(cert.raw).publicKey.export({type:'spki',format:'der'}))!==peer.spki)
          return Error('TLS public key changed');
      }},accept);
    req.on('error',reject);req.end(body);
  });
  try{
    const socket=response.socket;
    assert(socket.authorized&&hash(socket.getPeerX509Certificate().publicKey.export({type:'spki',format:'der'}))===peer.spki,
      'origin certificate');
    assert(response.statusCode===200&&!response.headers['content-encoding'],'HTTPS status');
    const chunks=[];let n=0;
    for await(const chunk of response){n+=chunk.length;assert(n<=262144,'response bound');chunks.push(chunk)}
    assert(response.complete);
    return decode(Buffer.concat(chunks));
  }finally{response.destroy()}
}

function common(headers,at){
  assert(Array.isArray(headers)&&headers.length===2,'both finalized responses');
  const [a,b]=headers.map(h=>verifySepoliaHeader(h,{now:at,maxAgeSeconds:3600,maxFutureSeconds:0}));
  assert.deepEqual(a,b,'conflicting finalized execution headers');
  // This exercise deliberately requires an occupied boundary and a nearby, occupied
  // checkpoint. Two epochs of lookback give EIP-4788 time to record the parent root.
  const finalized=(a.timestamp-stamp(0))/12+1;
  assert(Number.isSafeInteger(finalized)&&finalized>=353024*32&&finalized%32===0,'epoch boundary unavailable');
  const slot=finalized-64;
  return {slot,finalized,header:a};
}
export function timely(slot,at,when){
  assert(Number.isSafeInteger(at)&&Number.isSafeInteger(when)&&stamp(slot)<=at&&
    at<=when&&when-stamp(slot)<=3600,'outside the one-hour root window');
}
export async function recover(record,selected,when,historical=false){
  const {began,at,headers,proof}=record;
  assert(record.schema==='caw/sepolia/origin-observation/1'&&record.network===11155111&&
    record.policy===hash(encode(policy(selected)))&&Number.isSafeInteger(began)&&
    Number.isSafeInteger(at)&&Number.isSafeInteger(when)&&at>=began&&at-began<=90&&at<=when,
    'origin policy or time');
  const {slot,finalized,header}=common(headers,began);
  timely(slot,at,historical?at:when);
  const time=stamp(slot+1),i=time%8191,keys=[word(i),word(i+8191)];
  const state=await proveSlots({stateRoot:header.stateRoot,executionHash:header.hash},async()=>proof,roots,code,keys);
  assert.equal(state(keys[0]),BigInt(time),'wrong ring timestamp');
  const root=word(state(keys[1]));
  assert(beacon(root),'empty checkpoint');
  return {slot,root,finalized,at,height:header.number,hash:header.hash,stateRoot:header.stateRoot,expires:stamp(slot)+3600};
}

async function acquire(input,digest,destination){
  const p=policy(open(input,digest,4096));
  const began=clock();
  const headers=await Promise.all(p.peers.map(async peer=>{
    assert.equal(await rpc(peer,'eth_chainId',[]),'0xaa36a7','Sepolia required');
    const {transactions,uncles,size,totalDifficulty,withdrawals,...header}=
      await rpc(peer,'eth_getBlockByNumber',['finalized',false]);
    return header;
  }));
  const {slot,header}=common(headers,began);
  const i=stamp(slot+1)%8191;
  const proof=await rpc(p.peers[p.proof],'eth_getProof',
    [roots,[word(i),word(i+8191)],{blockHash:header.hash,requireCanonical:true}]);
  const data={schema:'caw/sepolia/origin-observation/1',network:11155111,policy:hash(encode(p)),
    began,at:clock(),headers,proof};
  const result=await recover(data,p,clock());
  return {...result,observation:store(destination,encode(data)),livePinnedHttps:true,
    independentlyOperated:false,trustEstablished:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,...args]=process.argv.slice(2);
    assert(mode==='--online'&&args.length===3,'supply policy, separate digest and new file');
    console.log(JSON.stringify(await acquire(...args),null,2));
  }catch(e){
    console.error('INCOMPLETE. '+(e.code==='ERR_ASSERTION'?e.message.split('\n')[0].slice(0,90):
      /^(TLS public key changed|Sepolia header:)/.test(e.message)?e.message:'Check pinned origins, proof availability and clock.'));
    process.exitCode=2;
  }
}
