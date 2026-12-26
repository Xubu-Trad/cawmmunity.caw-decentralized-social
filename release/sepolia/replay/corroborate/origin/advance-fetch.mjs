// Optional acquisition. Inputs are public Sepolia light-client responses,
// never an account identifier. The holder can supply the same responses
// offline. The response source selects neither the root nor the block.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {request,Agent} from 'node:http';
import {read,lightClient} from '../../../observer/transport.mjs';
import {decode} from '../../independent/anchor.mjs';
import {tree} from '../../beacon/header.mjs';
import {beacon,clock,encode,store} from './collect.mjs';
import {config,ready,verify} from './advance-held.mjs';

const period=slot=>Math.floor(slot/8192);
export function localReader(port){
  assert(/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535,'loopback beacon port');
  const agent=new Agent({keepAlive:false,proxyEnv:{}});
  const host='127.0.0.1';
  return async path=>{
    const res=await new Promise((resolve,reject)=>{
      const req=request({host,port:+port,method:'GET',path:'/eth/v1/beacon/light_client/'+path,
        agent,signal:AbortSignal.timeout(15000),headers:{accept:'application/json',
          'accept-encoding':'identity','cache-control':'no-store'}},resolve);
      req.on('error',reject);req.end();
    });
    try{
      assert(res.socket.remoteAddress===host&&res.statusCode===200&&
        /^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')&&
        (res.headers['content-encoding']??'identity')==='identity','beacon HTTP response');
      const parts=[];let size=0;
      for await(const b of res){
        size+=b.length;assert(size<=1048576,'response bound');parts.push(b);
      }
      assert(res.complete,'partial response');
      return decode(Buffer.concat(parts));
    }finally{res.destroy()}
  };
}

export async function material(peer,point,execution,get){
  assert(beacon(point.root)&&point.hash===execution.hash,'chosen execution head');
  const [start,tip]=await Promise.all([get('bootstrap/'+point.root),get('finality_update')]);
  const fin=tip.data.finalized_header.beacon;
  const signature=Number(tip.data.signature_slot);
  assert(Number(fin.slot)===point.finalized&&Number.isSafeInteger(signature)&&signature>point.finalized,
    'finality changed, repeat both observations');
  const first=period(peer.slot),last=period(signature);
  assert(last-first===0||last-first===1,'update range');
  const transitions=[];
  if(last>first){
    const changes=await get('updates?start_period='+first+'&count=1');
    assert(Array.isArray(changes)&&changes.length===1,'one outgoing update');
    const update=changes[0];
    const header=update.data.finalized_header.beacon;
    const height=Number(header.slot);
    assert(Number.isSafeInteger(height)&&height>0,'rotation slot');
    let bridge=null;
    if(height<(period(point.slot)===first?point.slot:peer.slot)){
      assert(period(height)===first,'bridge period');
      const root=tree(header);
      assert(beacon(root),'bridge root');
      bridge={root,bootstrap:await get('bootstrap/'+root)};
    }
    transitions.push({update,bridge});
  }
  return {start,frame:{at:clock(),tip,execution},transitions};
}

export async function obtain(args){
  const [transport,op,...rest]=args;
  assert((transport==='public'||op==='current')&&['current','control'].includes(op),'explicit source and mode');
  const get=transport==='public'?path=>read(lightClient+path):localReader(transport);
  const output=rest.pop();
  assert(output,'output required');
  const a=config([op,...rest],true);
  const {c}=a;
  const started=clock();
  const p=await ready(c,a.rest,true);
  if(c.local)assert(c.seal.at+2*c.error<started,'seal must precede request');
  c.next=await material(c.peer,p,c.left.head,get);
  assert(c.next.frame.at>=started,'clock moved back');
  const {report}=await verify(c,true);
  const bytes=encode(c.next);
  const now=clock();
  assert(now>=report.checkedAt&&now<report.expiresExclusive&&bytes.length<=1048576,'response age or size');
  return {scope:report.scope,sha256:store(output,bytes),slot:p.slot,hash:p.hash,
    rotations:report.rotations,initialTrustEstablished:false,independentCustody:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  obtain(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the held pins, sampling order, finalized window and beacon availability.');
    process.exitCode=2;
  });
}
