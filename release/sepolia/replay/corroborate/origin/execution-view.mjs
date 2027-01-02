// Optional observation of an already trusted Sepolia execution node.
// Fixed reads on one explicit IPv4 loopback port. Never send a beacon
// selection, proof, account, URL, archive record or control label.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {randomBytes} from 'node:crypto';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {clock,encode,hash,digest,stamp} from './collect.mjs';
import {age,chain,uint} from './common-window.mjs';
import {checkSampleTime} from './common-source.mjs';

const host='127.0.0.1',schema='caw/sepolia/local-execution-view/1';
const methods=['eth_chainId','eth_syncing','eth_getBlockByNumber','eth_syncing',
  'eth_chainId','eth_getBlockByNumber','eth_syncing','eth_chainId'];
const bodyOnly=['transactions','withdrawals','uncles','size','totalDifficulty'];
const limit=65536;

function query(i){
  const method=methods[i],params=method==='eth_getBlockByNumber'?['finalized',false]:[];
  return {jsonrpc:'2.0',id:i+1,method,params};
}

// Only header fields are retained. Ignore the transaction list, withdrawal
// data and optional presentation fields. The execution body is not checked.
function trim(reply,i){
  assert(fields(reply,'jsonrpc id result')&&reply.jsonrpc==='2.0'&&reply.id===i+1);
  const val=reply.result;
  switch(methods[i]){
    case 'eth_chainId':assert.equal(val,'0xaa36a7');break;
    case 'eth_syncing':assert.equal(val,false);break;
    case 'eth_getBlockByNumber':{
      assert(val&&typeof val==='object'&&!Array.isArray(val));
      const header=Object.fromEntries(Object.entries(val).filter(([k])=>!bodyOnly.includes(k)));
      return header;
    }
    default:assert.fail();
  }
  return val;
}

async function read(port,i){
  const q=query(i),body=encode(q);
  const agent=new Agent({keepAlive:false,proxyEnv:{}});
  let r;
  try{
    r=await new Promise((resolve,reject)=>{
      const req=request({host,port:Number(port),agent,method:'POST',path:'/',maxHeaderSize:8192,
        signal:AbortSignal.timeout(5000),headers:{'content-type':'application/json',
          accept:'application/json','accept-encoding':'identity','cache-control':'no-store',
          'content-length':body.length}},resolve);
      req.on('error',reject);
      req.end(body);
    });
    assert(r.statusCode===200&&r.socket.remoteAddress===host&&r.socket.remotePort===Number(port));
    assert(r.headersDistinct['content-type']?.length===1&&
      /^application\/json(?:\s*;|$)/i.test(r.headers['content-type'])&&
      (r.headersDistinct['content-encoding']?.length??0)<=1&&
      (r.headers['content-encoding']??'identity')==='identity');
    const parts=[];
    let size=0;
    for await(const chunk of r){
      size+=chunk.length;
      assert(size<=(methods[i]==='eth_getBlockByNumber'?524288:8192));
      parts.push(chunk);
    }
    const bytes=Buffer.concat(parts);
    assert(r.complete&&size>0&&!bytes.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])));
    return {query:q,value:trim(decode(bytes),i)};
  }finally{r?.destroy();agent.destroy()}
}

export function executionNote(view,pin,now){
  assert(Buffer.isBuffer(view)&&view.length>0&&view.length<=limit&&uint(now));
  assert(Buffer.isBuffer(pin)&&pin.equals(Buffer.from(hash(view)+'\n')),'execution bytes');
  const record=decode(view);
  assert(encode(record).equals(view)&&fields(record,'schema chain began times entries salt')&&
    record.schema===schema&&record.chain===chain&&digest(record.salt)&&uint(record.began));
  const {times,entries,began}=record;
  assert(Array.isArray(entries)&&entries.length===methods.length&&
    Array.isArray(times)&&times.length===methods.length);
  const end=times.at(-1);
  assert(times.every((t,i)=>uint(t)&&t>=(i?times[i-1]:began))&&end<=now&&end-began<=45);
  let previous=null;
  for(const [i,entry] of entries.entries()){
    assert(fields(entry,'query value'));
    assert.deepEqual(entry.query,query(i));
    const value=entry.value;
    if(methods[i]==='eth_chainId')assert.equal(value,'0xaa36a7');
    else if(methods[i]==='eth_syncing')assert.equal(value,false);
    else{
      assert(bodyOnly.every(k=>!Object.hasOwn(value,k)));
      // Each read must pass its own clock check. Only the elapsed age is
      // observer-relative. Compare every verified header field including RLP.
      const {ageSeconds,...header}=verifySepoliaHeader(value,{now:times[i],maxAgeSeconds:1785,maxFutureSeconds:0});
      assert.equal(ageSeconds,times[i]-header.timestamp);
      const slot=Number(value.slotNumber),target=32*(Math.floor(slot/32)+1);
      assert([1,2].includes(target-slot)&&age(target,began,end,15)&&now+15<stamp(target)+1800);
      if(previous)assert.deepEqual(header,previous,'finalized execution changed');
      previous=header;
    }
  }
  return encode({schema:'caw/sepolia/outside-execution/1',chain,observedAt:end,
    height:previous.number,hash:previous.hash});
}

export async function observeExecution(port){
  assert(typeof port==='string'&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535);
  const began=clock(),tick=process.hrtime.bigint(),times=[],entries=[];
  for(let i=0;i<methods.length;i++){
    const entry=await read(port,i),at=clock();
    checkSampleTime(began,times.at(-1)??began,at,process.hrtime.bigint()-tick);
    entries.push(entry);
    times.push(at);
  }
  const bytes=encode({schema,chain,began,times,entries,salt:randomBytes(32).toString('hex')});
  executionNote(bytes,Buffer.from(hash(bytes)+'\n'),clock());
  return bytes;
}
