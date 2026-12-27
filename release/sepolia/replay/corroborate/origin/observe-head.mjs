// Optional, read-only observation. A public HTTPS response does not establish
// operator independence. Never run a collector from a supplied history.
import assert from 'node:assert/strict';
import {createHash,X509Certificate} from 'node:crypto';
import {request} from 'node:https';
import {checkServerIdentity,rootCertificates} from 'node:tls';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {tree} from '../../beacon/header.mjs';
import {startCommittee} from '../../../observer/finality.mjs';
import {outsidePeers,firstPoint,readPoint} from './outside-return.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const when=()=>Math.floor(Date.now()/1000);
const readPublic=async (path,cert,rpc)=>{
  const response=await new Promise((yes,no)=>{
    const u=new URL(path);
    const req=request(u,{method:rpc?'POST':'GET',agent:false,ca:rootCertificates,
      minVersion:'TLSv1.2',rejectUnauthorized:true,signal:AbortSignal.timeout(15000),
      headers:{accept:'application/json','cache-control':'no-store',...(rpc?{'content-type':'application/json'}:{})},
      checkServerIdentity(host,leaf){
        const err=checkServerIdentity(host,leaf);
        if(err)return err;
        if(host!==u.hostname||cert&&digest(new X509Certificate(leaf.raw).publicKey.export({type:'spki',format:'der'}))!==cert)
          return Error('HTTPS origin key mismatch at '+u.hostname);
      }},yes);
    req.on('error',no);
    req.end(rpc?JSON.stringify(rpc):undefined);
  });
  try{
    assert.equal(response.statusCode,200,'HTTP status '+response.statusCode+' at '+new URL(path).hostname);
    assert(!response.headers['content-encoding'],'unsupported encoding');
    let n=0;const data=[];
    for await(const part of response){n+=part.length;assert(n<=1048576,'response limit');data.push(part)}
    assert(response.complete);
    return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(data)));
  }finally{response.destroy()}
};
const rpc=async(method,params)=>{
  assert(['eth_getBlockByHash','eth_getProof'].includes(method));
  const body=await readPublic('https://sepolia.gateway.tenderly.co',null,{id:1,jsonrpc:'2.0',method,params});
  const phase=method==='eth_getBlockByHash'?'execution header':
    params[0]==='0x000f3df6d732807ef1319fb7b8bb8522d0beac02'?'beacon root history proof':'execution hash history proof';
  const status=Number.isSafeInteger(body?.error?.code)?' (RPC '+body.error.code+')':'';
  assert(body?.jsonrpc==='2.0'&&body.id===1&&!Object.hasOwn(body,'error')&&body.result,'missing '+phase+status);
  return body.result;
};
const light=part=>readPublic('https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/'+part);
const root=s=>typeof s==='string'&&/^0x[0-9a-f]{64}$/.test(s)&&s!=='0x'+'0'.repeat(64);
const stamp=n=>1655733600+n*12;
const key=n=>'0x'+BigInt(n).toString(16).padStart(64,'0');
export async function observe(lastSlot,lastHeight,error=15){
  assert(Number.isSafeInteger(error)&&error>0&&error<=120,'clock bound');
  assert(Number.isSafeInteger(lastSlot)&&lastSlot>=11296768&&lastSlot%32===0&&Number.isSafeInteger(lastHeight)&&lastHeight>0,'earlier point');
  const began=when();
  const records=await Promise.all(outsidePeers.map(async([origin,pin])=>{
    const data=await readPublic(origin+'/eth/v1/beacon/states/head/finality_checkpoints',pin);
    assert((data.execution_optimistic===false||(!Object.hasOwn(data,'execution_optimistic')&&origin!==outsidePeers[2][0]))&&
      data.data.finalized&&root(data.data.finalized.root),'unusable view');
    return {origin,pin,at:when(),value:data};
  }));
  const marked=when();
  const tip=records[0].value.data.finalized;
  for(const {value} of records)assert.deepEqual(value.data.finalized,tip,'outside views differ');
  const slot=Number(tip.epoch)*32;
  assert(Number.isSafeInteger(slot)&&lastSlot<slot&&slot-lastSlot<8191&&began-error>=stamp(slot)&&marked+error<stamp(slot)+1800,'outside age or window');
  const update=await light('finality_update');
  const observed=when();
  const fin=update.data.finalized_header;
  assert.equal(tree(fin.beacon),tip.root,'finalized views disagree');
  assert.equal(fin.beacon.slot,String(slot),'skipped boundary');
  assert(observed-error>=stamp(Number(update.data.signature_slot)),'signature time overlaps clock uncertainty');
  assert(root(fin.execution_block_hash),'invalid execution hash');
  const {transactions,uncles,withdrawals,totalDifficulty,size,...execution}=
    await rpc('eth_getBlockByHash',[fin.execution_block_hash,false]);
  const h=verifySepoliaHeader(execution,{now:when(),hash:fin.execution_block_hash,maxAgeSeconds:1800,maxFutureSeconds:0});
  assert(h.number>lastHeight&&h.number-lastHeight<8191,'execution window');
  const ref={blockHash:h.hash,requireCanonical:true};
  const i=stamp(lastSlot+1)%8191;
  const roots=await rpc('eth_getProof',['0x000f3df6d732807ef1319fb7b8bb8522d0beac02',[key(i),key(i+8191)],ref]);
  const blocks=await rpc('eth_getProof',['0x0000f90827f1c53a10cb7a02335b175320002935',[key(lastHeight%8191)],ref]);
  const end=when();
  assert(end>=observed&&end+error<stamp(slot)+1800,'expired during observation');
  return {schema:'caw/sepolia/outside-head/1',began,marked,records,update,observed,execution,roots,blocks,end};
}

async function preparePeriod(record,bootstrap,error){
  const {a,prior}=record;
  const began=when(),period=Math.floor(a.slot/8192);
  assert(began+error<stamp(a.slot)+1800,'observation expired');
  const steps=await light('updates?start_period='+period+'&count=1');
  assert(Array.isArray(steps)&&steps.length===1,'one transition');
  const [step]=steps,slot=period*8192;
  assert(step.data.finalized_header.beacon.slot===String(slot)&&slot<a.slot&&a.slot-slot<8191,'unavailable first slot');
  const t=stamp(slot+1),i=t%8191,ref={blockHash:prior.executionHash,requireCanonical:true};
  const roots=await rpc('eth_getProof',['0x000f3df6d732807ef1319fb7b8bb8522d0beac02',[key(i),key(i+8191)],ref]);
  const beacon=tree(step.data.finalized_header.beacon);
  const start=await light('bootstrap/'+beacon);
  const at=when();
  const origin=startCommittee(beacon,start);
  assert.deepEqual(start.data.current_sync_committee,bootstrap.data.current_sync_committee,'committee changed');
  assert(origin.base===slot&&origin.period===period,'period start');
  origin.advance(step,at-error);
  const begin=when(),hash=start.data.header.execution_block_hash;
  assert(root(hash)&&hash===step.data.finalized_header.execution_block_hash,'execution binding');
  const {transactions,uncles,withdrawals,totalDifficulty,size,...execution}=await rpc('eth_getBlockByHash',[hash,false]);
  const h=verifySepoliaHeader(execution,{now:when(),hash,maxAgeSeconds:98304,maxFutureSeconds:0});
  const blocks=await rpc('eth_getProof',['0x0000f90827f1c53a10cb7a02335b175320002935',[key(h.number%8191)],ref]);
  const end=when();
  assert(end+error<stamp(a.slot)+1800,'observation expired');
  return {schema:'caw/sepolia/reopen-period/1',began,at,roots,start,step,begin,end,execution,blocks};
}

const save=(out,packet)=>{
  const raw=Buffer.from(JSON.stringify(packet)+'\n');
  assert(raw.length<=1048576,'record too large');
  writeFileSync(out,raw,{flag:'wx',mode:0o600,flush:true});
  return digest(raw);
};

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,uncertainty,...args]=process.argv.slice(2);
    const e=Number(uncertainty);
    assert(/^[1-9][0-9]{0,2}$/.test(uncertainty)&&e<=120,'declare a clock error in seconds');
    if(mode==='--public-read-only'){
      const [slot,height,out]=args;
      assert(args.length===3&&/^\d{8}$/.test(slot)&&/^\d{8}$/.test(height)&&out,'earlier slot, height and new file');
      const packet=await observe(Number(slot),Number(height),e);
      console.log(JSON.stringify({sha256:save(out,packet),slot:packet.update.data.finalized_header.beacon.slot,
        at:packet.end,operatorIndependence:false}));
    }else{
      assert(mode==='--public-start'&&(args.length===6||args.length===7),'see OUTSIDE-RETURN.md');
      const [olderRoot,height,base,pin,first,out,periodOut]=args;
      assert(/^\d{8}$/.test(height)&&out&&(!periodOut||periodOut!==out),'separate unused paths');
      const record=await firstPoint({error:e,olderRoot,olderHeight:Number(height),olderStart:readPoint(base),
        pin,firstBytes:readPoint(first)});
      const {a,prior,first:point}=record;
      assert(point.end<=when()&&when()+e<stamp(a.slot)+1800,'expired first input');
      const bootstrap=await light('bootstrap/'+a.root);
      assert(startCommittee(a.root,bootstrap).base===a.slot&&
        bootstrap.data.header.execution_block_hash===prior.executionHash,'bootstrap differs');
      const info={bootstrap:save(out,bootstrap),status:'collected for offline verification'};
      if(periodOut)info.period=save(periodOut,await preparePeriod(record,bootstrap,e));
      console.log(JSON.stringify(info));
    }
  }catch(e){
    const message=e.code==='ERR_ASSERTION'||/^(HTTP status |HTTPS origin |Sepolia light client:)/.test(e.message)?
      e.message.split('\n')[0].slice(0,100):'check input availability, occupied slots, HTTPS pins and clock';
    console.error('INCOMPLETE. '+message);process.exitCode=2;
  }
}
