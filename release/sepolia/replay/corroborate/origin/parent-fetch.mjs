// Explicit local beacon HTTP API only. Never use a supplied host or URL.
// The output is a private observation. It does not authenticate the peer.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {dirname,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {constants,openSync,closeSync,writeFileSync,lstatSync,realpathSync,fsyncSync} from 'node:fs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {readHeader} from '../../beacon/header.mjs';
import {good,network,width,genesis,stamp,root,descend,bytes,fingerprint} from './parent-line.mjs';

const host='127.0.0.1';
const clock=()=>Math.floor(Date.now()/1000);
const finalized='/eth/v1/beacon/headers/finalized';
const identity='/eth/v1/beacon/genesis';
const portOK=p=>typeof p==='string'&&/^[1-9][0-9]{3,4}$/.test(p)&&+p>=1024&&+p<=65535;

export function client(port){
  assert(portOK(port),'local beacon port');
  const agent=new Agent({keepAlive:true,maxSockets:1,proxyEnv:{}});
  async function get(path){
    assert(path===finalized||path===identity||/^\/eth\/v1\/beacon\/headers\/0x[a-f0-9]{64}$/.test(path),
      'header or genesis only');
    const response=await new Promise((resolve,reject)=>{
      const req=request({host,port:+port,path,agent,method:'GET',signal:AbortSignal.timeout(5000),maxHeaderSize:8192,
        headers:{accept:'application/json','accept-encoding':'identity','cache-control':'no-store'}},resolve);
      req.once('error',reject);req.end();
    });
    try{
      assert(response.statusCode===200&&response.socket.remoteAddress===host&&response.socket.remotePort===+port&&
        /^application\/json(?:\s*;|$)/i.test(response.headers['content-type']||'')&&
        (response.headers['content-encoding']??'identity')==='identity','bad header response');
      const chunks=[];
      let size=0;
      for await(const b of response){
        size+=b.length;assert(size<=4096,'oversized local header');chunks.push(b);
      }
      assert(response.complete,'truncated local header');
      return parseBoundedJson(new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks)),4096);
    }finally{response.destroy()}
  }
  return {get,close:()=>agent.destroy()};
}

export async function capture(get,side,end,slot,expected,now=clock){
  const began=now();
  assert((side==='a'||side==='b')&&good(end)&&good(slot)&&slot<1e9&&slot%32===0&&end%32===0&&
    slot-end>=256&&slot-end<=width&&root(expected)&&good(began)&&
    stamp(slot)<=began&&began<stamp(slot)+1800,'target and age');
  let time=began;
  async function read(path){
    const reply=await get(path);
    const t=now();
    assert(good(t)&&time<=t&&t-began<=120&&t<stamp(slot)+1800,'clock or cutoff');
    time=t;
    return reply;
  }
  const chain=await read(identity);
  assert.deepEqual(chain,{data:genesis},'wrong network');
  const headers=[];
  let id=expected,prior=slot+1;
  while(prior>end){
    const row=await read(headers.length?'/eth/v1/beacon/headers/'+id:finalized);
    const item=readHeader(row);
    assert(item.root===id&&item.slot<prior&&item.slot>=end&&(headers.length||item.slot===slot),
      'missing block or different parent');
    headers.push(row);
    id=item.message.parent_root;prior=item.slot;
  }
  const last=await read(finalized),tail=readHeader(last);
  assert(tail.root===expected&&tail.slot===slot,'finality changed while recording');
  descend(headers,[{slot,root:expected},{slot:end,root:readHeader(headers.at(-1)).root}]);
  return {schema:'caw/sepolia/parent-line/1',network,side,genesis:chain,began,at:time,headers,last};
}

function install(path,copy){
  const dir=dirname(path),stat=lstatSync(dir),data=bytes(copy);
  assert(data.length<=1048576&&isAbsolute(path)&&realpathSync(dir)===dir&&stat.isDirectory()&&
    stat.uid===process.getuid()&&!(stat.mode&0o077),'private parent or size');
  const dfd=openSync(dir,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const fd=openSync(path,'wx',0o600);
    try{writeFileSync(fd,data);fsyncSync(fd)}finally{closeSync(fd)}
    fsyncSync(dfd);
  }finally{closeSync(dfd)}
  return fingerprint(data);
}
export async function run([mode,side,port,early,latest,target,out,...extra]){
  process.umask(0o077);
  assert(mode==='--loopback'&&process.platform==='linux'&&[early,latest].every(s=>
    typeof s==='string'&&/^[1-9][0-9]{6,8}$/.test(s))&&isAbsolute(out)&&!extra.length,'explicit local API');
  const source=client(port);
  try{
    const c=await capture(source.get,side,Number(early),Number(latest),target);
    return {scope:'LOCAL_HEADERS_ONLY',headers:c.headers.length,sha256:install(out,c),
      independentCustody:false,initialTrustEstablished:false,signingEnabled:false};
  }finally{source.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(()=>{
    console.error('INCOMPLETE. Keep the disagreement. Check the two local views, occupied slots and time window.');
    process.exitCode=2;
  });
