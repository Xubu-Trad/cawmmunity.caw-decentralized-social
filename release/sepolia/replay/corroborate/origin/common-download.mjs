// This process accepts no checkpoint, path, participant data or query options.
// Its output files contain public chain data. No browser profile or wallet.
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {X509Certificate} from 'node:crypto';
import {request} from 'node:https';
import {rootCertificates,checkServerIdentity} from 'node:tls';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {readHeader,tree} from '../../beacon/header.mjs';
import {outsidePeers} from './outside-return.mjs';
import {routes} from './public-committee.mjs';
import {hash,stamp,clock,beacon,encode} from './collect.mjs';
import {slots,keys,chain,age,historyAddress,period} from './common-window.mjs';
const now=clock;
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
          return Object.assign(Error('HTTPS origin key differs'),{code:'FIXED_KEY_MISMATCH'});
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


function save(file,obj){
  const bytes=encode(obj);
  assert(bytes.length<=1048576,'report too large');
  writeFileSync(file,bytes,{flag:'wx',flush:true,mode:0o600});
  assert.deepEqual(readFileSync(file),bytes,'short write');
  return hash(bytes);
}

// For public integration tests only. The two HTTPS readers overlap with
// parts of the download paths. This cannot establish external custody.
async function publicReference(mode){
  const began=now();
  const [a,b,c]=outsidePeers;
  const consensus='/eth/v1/beacon/';
  const gather=([base,pin],endpoint)=>read(base+consensus+endpoint,{pin});
  const [one,two,header]=await Promise.all([
    mode==='public-example'?gather(a,'states/head/finality_checkpoints'):null,
    gather(b,'states/head/finality_checkpoints'),gather(c,'headers/finalized')
  ]);
  const {root,slot}=readHeader(header);
  for(const v of mode==='public-example'?[one,two]:[two]){
    assert(v.execution_optimistic!==true&&v.data.finalized.epoch===String(slot/32)&&
      v.data.finalized.root===root,'different checkpoint services');
  }
  const bootstrap=await read(c[0]+consensus+'light_client/bootstrap/'+root,{pin:c[1]});
  const at=now();
  assert(age(slot,began,at,15)&&tree(bootstrap.data.header.beacon)===root,'reference age or header');
  return {schema:'caw/sepolia/window-public-example/1',chain,mode,error:15,began,at,one,two,header,bootstrap};
}

// Optional separate public-example mode. Preserve the original arrival and
// wait for the clock margin to pass BEFORE using the head to request proofs.
// This never retimes an earlier observation, changes the cutoff or sleeps
// until a future-dated update becomes plausible.
async function dwell(){
  const start=process.hrtime.bigint();
  await pause(16200);
  assert(process.hrtime.bigint()-start>=16000000000n,'short dwell');
}
export async function gatherWindow(label,get=read,time=now,hold=null,linked=false){
  assert(typeof linked==='boolean');
  assert(Object.hasOwn(routes,label));
  const [consensus,rpc]=routes[label],began=time();
  const light=path=>get(consensus+'/eth/v1/beacon/light_client/'+path);
  const update=await light('finality_update'),arrived=time();
  const target=update.data.finalized_header;
  const slot=Number(target.beacon.slot),s=Number(update.data.signature_slot);
  assert(age(slot,began,arrived,15)&&Number.isSafeInteger(s)&&stamp(s)<=arrived,'future or stale response');
  if(hold)await hold();
  const seen=hold?time():arrived;
  if(hold)assert(seen-arrived>=16&&seen-arrived<=30,'invalid hold');
  assert(age(slot,began,seen,15),'public head outside age bound');
  assert(Number.isSafeInteger(s)&&seen-15>=stamp(s),'public signature age below clock bound at '+label+', '+(seen-stamp(s))+' seconds');
  const root=tree(target.beacon),blockHash=target.execution_block_hash;
  assert(beacon(blockHash)&&period(s)===period(slot)&&period(slot)===period(Math.floor((seen-stamp(0))/12)),
    'unsupported period boundary');
  const fn=async(method,params)=>{
    const r=await get(rpc,{body:{id:1,jsonrpc:'2.0',method,params}});
    assert(r.jsonrpc==='2.0'&&r.id===1&&r.result&&!Object.hasOwn(r,'error'),'public response incomplete');
    return r.result;
  };
  const parent=target.beacon.parent_root;
  assert(!linked||beacon(parent),'public parent required');
  const [steps,tip,block,proof,preceding]=await Promise.all([
    light('updates?start_period='+(period(slot)-2)+'&count=2'),
    light('bootstrap/'+root),
    fn('eth_getBlockByHash',[blockHash,false]),
    fn('eth_getProof',[historyAddress,keys(slot),{blockHash,requireCanonical:true}]),
    linked?get(consensus+'/eth/v1/beacon/headers/'+parent):null
  ]);
  const {transactions,uncles,withdrawals,totalDifficulty,size,...execution}=block;
  if(linked)assert.equal(readHeader(preceding).root,parent);
  const end=time();
  assert(age(slot,began,end,15)&&seen<=end&&slots(slot).length===4,'clock or history');
  const kind=hold?{schema:'caw/sepolia/window-public-hold/1',arrived}:{schema:'caw/sepolia/window-download/1'};
  if(linked){
    kind.schema=hold?'caw/sepolia/window-linked-hold/1':'caw/sepolia/window-linked/1';
    kind.preceding=preceding;
  }
  return {...kind,chain,label,began,seen,end,update,tip,execution,proof,steps};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===3);
    if(['public-example','overlap-example'].includes(process.argv[2])){
      const v=await publicReference(process.argv[2]);
      const digest=save('reference.json',v);
      assert(age(+v.header.data.header.message.slot,v.began,now(),15));
      console.log(JSON.stringify({scope:'PUBLIC_EXAMPLE_ONLY',mode:v.mode,digest,slot:+v.header.data.header.message.slot,
        at:v.at,stored:now(),independentCustody:false}));
    }else{
      const command=process.argv[2];
      assert(['public-window','held-public-window','linked-window','held-linked-window'].includes(command));
      const hold=command.startsWith('held-')?dwell:null;
      const [a,b]=await Promise.all(['publicnode','lodestar'].map(k=>gatherWindow(k,read,now,hold,command.endsWith("linked-window"))));
      const slot=+a.update.data.finalized_header.beacon.slot;
      assert(tree(a.update.data.finalized_header.beacon)===tree(b.update.data.finalized_header.beacon),'different finalized heads');
      const pins=[save('publicnode.json',a),save('lodestar.json',b)];
      const stored=now();
      assert(age(slot,Math.min(a.began,b.began),stored,15));
      console.log(JSON.stringify({scope:'UNVERIFIED_PUBLIC_DOWNLOADS',pins,slot,stored,independentCustody:false}));
    }
  }catch(e){
    console.error('INCOMPLETE. '+(e.code==='ERR_ASSERTION'?e.message.split('\n')[0].slice(0,75):e.code||'check services and files'));
    process.exitCode=2;
  }
}
