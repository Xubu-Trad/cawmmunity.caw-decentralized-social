// Explicit opt-in, numeric IPv4 loopback only. No arbitrary methods,
// caller-supplied endpoints, credentials, cookies, transaction bodies or names.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {dirname,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {constants,openSync,closeSync,lstatSync,realpathSync,fsyncSync} from 'node:fs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {fields} from '../../beacon/header.mjs';
import {store,clock} from './collect.mjs';
import {network,stamp,root,good} from './parent-line.mjs';
import {compact,shape,span} from './payload-line.mjs';
import {encodeWalk} from './payload-store.mjs';

const host='127.0.0.1';
const final='eth_getBlockByNumber';
const byHash='eth_getBlockByHash';
const chain='eth_chainId';

export function connection(port){
  assert(typeof port==='string'&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535,
    'local execution port');
  const agent=new Agent({keepAlive:true,maxSockets:1,proxyEnv:{}});
  let sent=0;
  async function ask(method,value){
    assert((method===chain&&value===undefined)||(method===final&&value==='finalized')||
      (method===byHash&&root(value)),'read-only execution methods');
    const id=++sent;
    const body=JSON.stringify({jsonrpc:'2.0',id,method,params:method===chain?[]:[value,false]});
    const response=await new Promise((resolve,reject)=>{
      const req=request({method:'POST',host,port:+port,path:'/',agent,maxHeaderSize:8192,
        signal:AbortSignal.timeout(5000),headers:{'content-type':'application/json','content-length':Buffer.byteLength(body),
          accept:'application/json','accept-encoding':'identity','cache-control':'no-store'}},resolve);
      req.once('error',reject);
      req.end(body);
    });
    try{
      assert(response.statusCode===200&&response.socket.remoteAddress===host&&
        response.socket.remotePort===+port&&/^application\/json(?:\s*;|$)/i.test(response.headers['content-type']||'')&&
        (response.headers['content-encoding']??'identity')==='identity','invalid RPC response');
      const chunks=[];
      let size=0;
      for await(const b of response){
        size+=b.length;
        assert(size<=1048576,'oversized response');
        chunks.push(b);
      }
      assert(response.complete,'incomplete response');
      const raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks));
      const message=parseBoundedJson(raw);
      assert(fields(message,'jsonrpc id result')&&message.jsonrpc==='2.0'&&message.id===id&&
        message.result!==null,'ambiguous block');
      return message.result;
    }finally{response.destroy()}
  }
  return {ask,close:()=>agent.destroy()};
}

export async function take(ask,side,low,first,high,tip,slot,now=clock){
  const began=now();
  assert((side==='a'||side==='b')&&good(low)&&good(high)&&high>low+1&&high-low<=span&&
    root(first)&&root(tip)&&first!==tip&&good(slot)&&slot<1e9&&slot%32===0&&good(began)&&
    stamp(slot)<=began&&began<stamp(slot)+1800,'selection or age');
  let at=began;
  async function read(method,v){
    const item=await ask(method,v);
    const t=now();
    assert(good(t)&&t>=at&&t-began<=120&&t<stamp(slot)+1800,'time limit or rollback');
    at=t;
    return item;
  }
  assert(await read(chain)==='0xaa36a7','different network');
  let hash=tip,upper=slot;
  const blocks=[],seen=new Set();
  for(let n=high;n>=low;--n){
    const raw=n===high?await read(final,'finalized'):await read(byHash,hash);
    const b=compact(raw,n,hash,at);
    const s=Number(b.slotNumber);
    assert(!seen.has(hash)&&s<upper&&s>=slot-1-span&&(n!==high||s===slot-1),
      'cycle, slot or newest stop');
    seen.add(hash);
    blocks.push(b);hash=b.parentHash;upper=s;
  }
  assert(blocks.at(-1).hash===first&&!seen.has(hash),'wrong previous root');
  const last=await read(final,'finalized');
  compact(last,high,tip,at);
  assert(await read(chain)==='0xaa36a7','network changed');
  return {meta:{schema:shape,network,side,began,at,count:blocks.length},blocks};
}

export async function run([mode,side,port,l,first,h,tip,s,path,...rest]){
  process.umask(0o077);
  assert(mode==='--loopback'&&process.platform==='linux'&&[l,h,s].every(n=>
    typeof n==='string'&&/^[1-9][0-9]{6,8}$/.test(n))&&!rest.length&&isAbsolute(path),'local execution only');
  const dir=dirname(path),info=lstatSync(dir);
  assert(info.isDirectory()&&realpathSync(dir)===dir&&info.uid===process.getuid()&&!(info.mode&0o077),
    'private output directory');
  const local=connection(port);
  try{
    const c=await take(local.ask,side,+l,first,+h,tip,+s);
    const buf=encodeWalk(c);
    const fd=openSync(dir,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
    try{
      const sha256=store(path,buf);
      fsyncSync(fd);
      return {scope:'LOCAL_EXECUTION_HEADERS_ONLY',blocks:c.meta.count,sha256,initialTrustEstablished:false,
        independentCustody:false,executionReplayed:false,publicTransactions:false,signingEnabled:false};
    }finally{closeSync(fd)}
  }finally{local.close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(()=>{
    console.error('INCOMPLETE. Keep the discrepancy. Check local finalized height, chain, parents and age.');
    process.exitCode=2;
  });
