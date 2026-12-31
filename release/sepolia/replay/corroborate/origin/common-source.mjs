// Optional, operator-local Sepolia source. No discovery, external clients,
// control labels or visitor identifier. This process never contacts an archive.
// It cannot prove that a node, its startup root or its clock is independent.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {constants,closeSync,fsyncSync,lstatSync,openSync,readdirSync,realpathSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {fields,readHeader} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {collect,inspect} from './operator.mjs';
import {beacon,clock,digest,encode,hash,stamp,store} from './collect.mjs';
import {chain,age,uint} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {readPoint} from './outside-return.mjs';

const local='127.0.0.1',limit=131072;
const format='caw/sepolia/local-source/1';
const checkpoints='/eth/v1/beacon/states/head/finality_checkpoints';
const bootstrap='/eth/v1/beacon/light_client/bootstrap/';
async function localGet(port,path){
  assert(typeof port==='string'&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<65536);
  assert(path===checkpoints||path.startsWith(bootstrap)&&beacon(path.slice(bootstrap.length)));
  const agent=new Agent({keepAlive:false,proxyEnv:{}});
  let res;
  try{
    res=await new Promise((resolve,reject)=>{
      const req=request({host:local,port:+port,method:'GET',agent,path,signal:AbortSignal.timeout(6000),
        headers:{accept:'application/json','accept-encoding':'identity','cache-control':'no-store'}},resolve);
      req.on('error',reject);req.end();
    });
    assert(res.socket.remoteAddress===local&&res.statusCode===200&&
      /^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')&&
      (res.headers['content-encoding']??'identity')==='identity','local response');
    const parts=[];let size=0;
    for await(const chunk of res){
      size+=chunk.length;
      assert(size<=(path===checkpoints?8192:limit),'record too large');
      parts.push(chunk);
    }
    assert(res.complete,'incomplete response');
    return decode(Buffer.concat(parts));
  }finally{res?.destroy();agent.destroy()}
}

function matches(data,tip){
  assert(fields(data,'execution_optimistic finalized data')&&data.execution_optimistic===false&&
    typeof data.finalized==='boolean'&&fields(data.data,'previous_justified current_justified finalized'));
  for(const c of Object.values(data.data))assert(fields(c,'epoch root')&&beacon(c.root)&&
    typeof c.epoch==='string'&&/^[1-9][0-9]{0,9}$/.test(c.epoch));
  const {finalized:f,current_justified:c,previous_justified:p}=data.data;
  assert(f.root===tip.root&&f.epoch===String(tip.slot/32)&&
    +p.epoch>=+f.epoch&&+p.epoch<=+c.epoch&&+c.epoch<=+f.epoch+4,'different local finality');
  for(const a of [f,p,c])for(const b of [f,p,c])if(a.epoch===b.epoch)assert(a.root===b.root);
}
export function examine(bundle,at,mode){
  assert(['current','historical'].includes(mode)&&uint(at));
  assert(fields(bundle,'schema chain first state second reference salt')&&bundle.schema===format&&
    bundle.chain===chain&&digest(bundle.salt));
  const {first,state,second,reference:r}=bundle;
  const historical=mode==='historical';
  for(const capture of [first,second]){
    assert(fields(capture.before,'data')&&fields(capture.after,'data'));
  }
  const a=inspect(first,at,historical),b=inspect(second,at,historical);
  assert(first.at<=second.began&&first.began<=second.at&&second.at<=at&&second.at-first.began<=45&&
    Number(first.after.data.head_slot)<=Number(second.before.data.head_slot),'source clock or head moved backwards');
  assert.deepEqual(a,b,'local finalized history changed');
  matches(state,a.tip);
  assert(fields(r,'schema chain error began at header bootstrap')&&r.schema==='caw/sepolia/window-local/1'&&
    r.chain===chain&&r.error===15&&r.began===first.began&&r.at===second.at&&
    age(a.tip.slot,r.began,r.at,r.error)&&
    (historical||at+r.error<stamp(a.tip.slot)+1800),'observation interval');
  assert.deepEqual(readHeader(r.header),a.tip,'local header');
  const recent=bootstrapPin(r.bootstrap);
  assert(recent.slot===a.tip.slot&&recent.root===a.tip.root,'different bootstrap');
  return {scope:historical?'HISTORICAL_ONLY':'LOCAL_OBSERVATION_ONLY',recent,
    referencePin:hash(encode(r)),independentCustody:false,initialTrustEstablished:false,releaseEnabled:false};
}
export async function observe(port){
  const first=await collect(port);
  const {tip}=inspect(first,clock());
  const state=await localGet(port,checkpoints);
  matches(state,tip);
  const boot=await localGet(port,bootstrap+tip.root);
  const second=await collect(port);
  const reference={schema:'caw/sepolia/window-local/1',chain,error:15,began:first.began,
    at:second.at,header:first.first,bootstrap:boot};
  const value={schema:format,chain,first,state,second,reference,salt:randomBytes(32).toString('hex')};
  examine(value,clock(),'current');
  return value;
}

const book='source.json',file='reference.json',receipt='separate.txt';
function owned(expected){
  const info=lstatSync('.');
  assert(process.platform==='linux'&&info.isDirectory()&&info.uid===process.getuid()&&
    (info.mode&0o077)===0&&realpathSync('.')===process.cwd());
  assert.deepEqual(readdirSync('.').sort(),[...expected].sort());
}
function loadLocal(path){
  const st=lstatSync(path);
  assert(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o077)===0&&st.size<=limit);
  return readPoint(path);
}
export function compareLocal(bytes,reference,separate,at,mode){
  assert(Buffer.isBuffer(bytes)&&bytes.length<=limit&&Buffer.isBuffer(reference)&&reference.length<=limit);
  assert(Buffer.isBuffer(separate)&&separate.equals(Buffer.from(hash(bytes)+'\n')),'separate pin');
  const value=decode(bytes);
  assert(encode(value).equals(bytes)&&encode(value.reference).equals(reference),'different bytes');
  return examine(value,at,mode);
}
async function main([mode,port]){
  process.umask(0o077);
  if(mode==='observe'){
    assert(process.argv.length===4);
    owned([]);
    const data=await observe(port);
    const bytes=encode(data);
    assert(bytes.length<=limit);
    owned([]);
    store(book,bytes);
    store(file,encode(data.reference));
    store(receipt,Buffer.from(hash(bytes)+'\n'));
    const dir=openSync('.',constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
    try{fsyncSync(dir)}finally{closeSync(dir)}
    owned([book,file,receipt]);
    compareLocal(loadLocal(book),loadLocal(file),loadLocal(receipt),clock(),'current');
    return 'OBSERVATION ONLY. Keep the pin separately. Do not send files to the project.';
  }
  assert(process.argv.length===3&&['historical','current'].includes(mode));
  const away=()=>assert(Object.values(networkInterfaces()).flat().every(v=>v.internal));
  away();owned([book,file]);assert(!process.stdin.isTTY);
  const parts=[];let length=0;
  for await(const part of process.stdin){length+=part.length;assert(length<=65);parts.push(part)}
  const status=compareLocal(loadLocal(book),loadLocal(file),Buffer.concat(parts),clock(),mode);
  owned([book,file]);away();
  if(mode==='current')assert(clock()+15<stamp(status.recent.slot)+1800);
  return status.scope+'. No independent trust or custody claim.';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  main(process.argv.slice(2)).then(s=>console.log(s)).catch(()=>{
    console.error('INCOMPLETE. Keep records local. No confirmation.');
    process.exitCode=2;
  });
