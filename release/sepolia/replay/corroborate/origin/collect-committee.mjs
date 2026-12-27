// Read public Sepolia data from fixed services only. No arbitrary URL, peer
// discovery, fallback, CAW account, API credential, signing or archive input.
import assert from 'node:assert/strict';
import {createHash,X509Certificate} from 'node:crypto';
import {request} from 'node:https';
import {checkServerIdentity,rootCertificates} from 'node:tls';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {tree} from '../../beacon/header.mjs';
import {outsidePeers} from './outside-return.mjs';
import {routes,checkTime,select,verifyBoth,binding} from './public-committee.mjs';

const now=()=>Math.floor(Date.now()/1000);
const hash=data=>createHash('sha256').update(data).digest('hex');
const sized=x=>{
  const b=Buffer.from(JSON.stringify(x)+'\n');
  assert(b.length<=1048576,'file size limit');
  return b;
};

async function read(url,{pin,body}={}){
  const u=new URL(url);
  assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.port,'fixed public origin');
  const res=await new Promise((yes,no)=>{
    const req=request(u,{method:body?'POST':'GET',agent:false,ca:rootCertificates,
      minVersion:'TLSv1.2',rejectUnauthorized:true,signal:AbortSignal.timeout(18000),
      headers:{accept:'application/json','cache-control':'no-store',...(body?{'content-type':'application/json'}:{})},
      checkServerIdentity(host,cert){
        const bad=checkServerIdentity(host,cert);
        if(bad)return bad;
        if(host!==u.hostname||pin&&hash(new X509Certificate(cert.raw).publicKey.export({type:'spki',format:'der'}))!==pin)
          return Error('HTTPS origin key differs');
      }},yes);
    req.on('error',no);
    req.end(body?JSON.stringify(body):undefined);
  });
  try{
    assert(res.statusCode===200&&!res.headers['content-encoding'],'HTTP status or encoding at '+u.hostname);
    const chunks=[];let length=0;
    for await(const b of res){length+=b.length;assert(length<=1048576,'response too large');chunks.push(b)}
    assert(res.complete,'partial response');
    return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks)));
  }finally{res.destroy()}
}

// This third route is an illustrative target only. A new operator should
// obtain and time the slot and root from their own synchronized client.
async function example(){
  const [base,pin]=outsidePeers[0];
  const view=await read(base+'/eth/v1/beacon/states/head/finality_checkpoints',{pin});
  assert(!Object.hasOwn(view,'execution_optimistic')||view.execution_optimistic===false,'optimistic observation');
  const {epoch,root}=view.data.finalized;
  assert(/^[1-9][0-9]{5,7}$/.test(epoch)&&/^0x[0-9a-f]{64}$/.test(root),'missing observation');
  return {slot:Number(epoch)*32,root,seen:now(),origin:base,pin,independentOrigin:false};
}

export async function gather(label,c,method,get=read){
  assert(Object.hasOwn(routes,label),'choose a fixed route');
  const [base,el]=routes[label];
  const light=p=>get(base+'/eth/v1/beacon/light_client/'+p);
  const open=root=>light('bootstrap/'+root);
  const began=now();
  checkTime(c,began,began,began,began);
  assert(method==='finality'||method==='period','choose finality or period before requesting data');
  const reply=method==='finality'?await light('finality_update'):
    await light('updates?start_period='+Math.floor(c.target/8192)+'&count=1');
  assert(method==='finality'||(Array.isArray(reply)&&reply.length===1),'missing full update');
  const update=method==='finality'?reply:reply[0];
  const observed=now();
  const header=update.data.finalized_header;
  assert(tree(header.beacon)===c.targetRoot&&header.beacon.slot===String(c.target),'finalized target moved or differs');
  assert(/^0x[0-9a-f]{64}$/.test(header.execution_block_hash),'execution reference');
  assert(observed-c.error>=1655733600+12*Number(update.data.signature_slot),'uncertain signature time');
  const steps=await light('updates?start_period='+Math.floor(c.first/8192)+'&count='+c.count);
  assert(Array.isArray(steps)&&steps.length===c.count,'incomplete period list');
  const oldRoot=tree(steps[0].data.finalized_header.beacon);
  const [first,second]=await Promise.all([open(c.firstRoot),open(c.secondRoot)]);
  const [earlier,tip]=await Promise.all([open(oldRoot),open(c.targetRoot)]);
  const result=await get(el,{body:{id:1,jsonrpc:'2.0',method:'eth_getBlockByHash',params:[header.execution_block_hash,false]}});
  assert(result?.id===1&&result.jsonrpc==='2.0'&&!Object.hasOwn(result,'error')&&result.result,'missing execution block');
  const {transactions,uncles,withdrawals,totalDifficulty,size,...execution}=result.result;
  const end=now();
  checkTime(c,began,observed,end,end);
  return sized({schema:'caw/sepolia/public-committees/1',route:label,method,selection:binding(c,method),began,observed,end,
    first,second,earlier,steps,tip,update,execution});
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,...values]=process.argv.slice(2);
    if(mode==='--public-example'&&!values.length){
      console.log(JSON.stringify(await example()));
    }else{
      const method=values.shift();
      assert(mode==='--public-read-only'&&values.length===12,'see PUBLIC-COMMITTEE.md');
      const pathB=values.pop(),pathA=values.pop();
      assert(pathA&&pathB&&pathA!==pathB,'two new output files');
      const choice=select(values);
      const [one,two]=await Promise.all([gather('publicnode',choice,method),gather('lodestar',choice,method)]);
      const report=verifyBoth('current',values,one,two);
      // Exclusive creation. If a write fails, treat both as incomplete.
      const save=(where,what)=>writeFileSync(where,what,{flag:'wx',mode:0o600,flush:true});
      save(pathA,one);save(pathB,two);
      assert(now()<choice.until,'expired before storage finished');
      console.log(JSON.stringify(report,null,2));
    }
  }catch(e){
    const why=e.code==='ERR_ASSERTION'||/^Sepolia light client:/.test(e.message)?
      e.message.split('\n')[0].slice(0,100):'check origins, HTTPS, local paths and clock';
    console.error('INCOMPLETE. '+why);process.exitCode=2;
  }
}
