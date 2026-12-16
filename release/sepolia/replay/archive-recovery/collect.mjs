// Explicit, optional historical reads. No credentials, automatic fallback,
// time-based retries, endpoint input, block search, wallet or signed operation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { extractNeighbor } from './neighbor.mjs';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { snapshot } from '../independent/acquire.mjs';
import { fixtures } from '../independent/fixtures.mjs';
import { extract } from '../independent/extract.mjs';
import { blocks } from '../portable-inputs/ancestry.mjs';
import { anchor } from '../onboard/history.mjs';
import { bodyFiles } from './references.mjs';
import { persist } from './rebuild.mjs';
import { decode } from '../independent/anchor.mjs';
import { verifySepoliaHeader } from '../../observer/headers.mjs';
import { inspectEthereumStateProof } from '../../../../reference/ethereum-state-proof.mjs';

const publicRPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const beacon = 'https://lodestar-sepolia.chainsafe.io';
const archive = 'https://pub-afa6b160acfb4919bda1d0e2a00b5b77.r2.dev/testnets/sepolia/exports/batches/';
const sha = b=>createHash('sha256').update(b).digest('hex');
const save = persist;
const json = obj=>Buffer.from(JSON.stringify(obj)+'\n');
const stamp = ()=>new Date().toISOString();
function folder(dir) {
  if (!existsSync(dir)) mkdirSync(dir,{mode:0o700});
  assert(realpathSync(dir)===dir && lstatSync(dir).isDirectory());
}
export async function get(url,request,record,bound=1048576) {
  const res=await fetch(url,{method:request?'POST':'GET',redirect:'error',credentials:'omit',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(bound>1048576?240000:30000),
    headers:request?{'content-type':'application/json','accept':'application/json'}:{},
    body:request?JSON.stringify(request):undefined});
  record.http=res.status;
  if (res.status!==200) {
    const retry=res.headers.get('retry-after');
    if (retry && /^[0-9]{1,9}$/.test(retry)) record.retryAfterSeconds=Number(retry);
    else if (retry && Number.isFinite(Date.parse(retry))) record.retryAfterUTC=new Date(retry).toISOString();
    await res.body?.cancel();
    throw Error('source declined');
  }
  let size=0;
  const parts=[];
  for await (const b of res.body) {
    size+=b.length;
    assert(size>0 && size<=bound);
    parts.push(b);
  }
  const bytes=Buffer.concat(parts);
  record.rawSha256=sha(bytes);
  record.responseBytes=size;
  return bytes;
}
export async function collect(mode,destination,fetchBytes=get) {
  assert(['blocks','witness','batch','bootstrap','first-proof'].includes(mode));
  const root=resolve(destination);
  folder(root);
  const log=mkdtempSync(join(root,'attempt-'));
  const summary={mode,started:stamp(),status:'INCOMPLETE',observations:[],sourceAttributionVerified:false,
    operatorIndependenceEstablished:false,initialTrustEstablished:false,executionVerified:false};
  let n=0, last=0;
  async function request(key,endpoint,body,file,verify) {
    const row={key,endpoint,at:stamp(),status:'INCOMPLETE',method:body?.method||'GET'};
    if(body)row.requestSha256=sha(Buffer.from(JSON.stringify(body)));
    summary.observations.push(row);
    try {
      if (existsSync(file)) {
        const data=snapshot(file);
        verify(decode(data));
        Object.assign(row,{status:'RETAINED',fileSha256:sha(data)});
        return;
      }
      if (last) await wait(Math.max(0,last+4500-Date.now()));
      row.at=stamp();
      const bytes=await fetchBytes(endpoint,body,row);
      const reply=decode(bytes);
      if(body){
        assert.equal(reply.jsonrpc,'2.0');
        assert.equal(reply.id,body.id);
        if(reply.error) {
          row.rpcCode=Number.isSafeInteger(reply.error.code)?reply.error.code:null;
          throw Error('RPC unavailable');
        }
        assert(reply.result!=null && Object.keys(reply).length===3);
      }
      const value=body?reply.result:reply;
      verify(value);
      const accepted=json(value);
      assert(accepted.length<=1048576);
      save(file,accepted);
      Object.assign(row,{status:'RECEIVED',fileSha256:sha(accepted)});
    } finally {
      last=Date.now();
      row.end=stamp();
      save(join(log,String(summary.observations.length)+'.json'),json(row));
    }
  }
  const rpc=(key,method,params,file,verify)=>request(key,publicRPC,{jsonrpc:'2.0',id:++n,method,params},file,verify);
  const header=(number,hash,raw)=>{
    const now=Math.floor(Date.now()/1000);
    return verifySepoliaHeader(raw,{number,hash,now,maxAgeSeconds:now,maxFutureSeconds:0});
  };
  try {
    if (mode==='bootstrap') {
      await request('base',beacon+'/eth/v1/beacon/light_client/bootstrap/'+anchor,
        null,join(root,'base.json'),value=>{
          assert.equal(value.version,'fulu');
          assert.equal(value.data.header.beacon.slot,'9032384');
        });
    } else for(const {number,hash,slot} of blocks) {
      const dir=join(root,String(number));
      folder(dir);
      const file=id=>join(dir,id+'.json');
      if(mode==='witness'||mode==='batch'){
        const pin=fixtures[number];
        const row={key:number+'/archive',endpoint:archive+pin.batch,method:'GET',at:stamp(),status:'INCOMPLETE'};
        summary.observations.push(row);
        try {
          const dest=file('external');
          const neighbor=mode==='batch' && number===12333044 ? join(root,'neighbor.json') : null;
          if (!existsSync(dest)){
            if (last) await wait(Math.max(0,last+4500-Date.now()));
            const bytes=await fetchBytes(row.endpoint,null,row,pin.length);
            assert.equal(bytes.length,pin.length);
            assert.equal(sha(bytes),pin.sha256);
            const tmp=mkdtempSync(join(tmpdir(),'caw-observed-'));
            try{
              const src=join(tmp,pin.batch);
              save(src,bytes);
              await extract(number,src,dest);
              if(neighbor)await extractNeighbor(12333074,src,neighbor);
            }finally{rmSync(tmp,{recursive:true,force:true})}
          }
          if(neighbor){
            row.neighborSha256=sha(snapshot(neighbor,10*1048576));
            assert.equal(row.neighborSha256,'f843339bca68ea76991199ac347e264ae952098e22959da56e55cea7bb8ece32');
          }
          const member=snapshot(dest,pin.bytes);
          assert.equal(sha(member),pin.digest);
          Object.assign(row,{fileSha256:pin.digest,status:row.rawSha256?'RECEIVED':'RETAINED'});
        } finally {
          last=Date.now(); row.end=stamp();
          save(join(log,String(summary.observations.length)+'.json'),json(row));
        }
      } else if (mode==='blocks') {
        await rpc(number+'/chain','eth_chainId',[],file('chain'),c=>assert.equal(c,'0xaa36a7'));
        await rpc(number+'/header','eth_getBlockByHash',[hash,false],file('header'),raw=>header(number,hash,raw));
        const h=decode(snapshot(file('header')));
        await request(number+'/payload',beacon+'/eth/v1/beacon/execution_payload_envelopes/'+(slot-1),null,
          file('payload'),doc=>{assert.equal(doc.data.message.payload.block_hash,hash);});
        await rpc(number+'/parent','eth_getBlockByHash',[h.parentHash,false],file('parent'),raw=>header(number-1,h.parentHash,raw));
      } else {
        const h=decode(snapshot(file('header')));
        header(number,hash,h);
        const parent=header(number-1,h.parentHash,decode(snapshot(file('parent'))));
        const {accountList}=bodyFiles(root,blocks.find(b=>b.number===number),[]);
        const [{address,keys}]=accountList;
        const storageKeys=keys.slice(0,8);
        const params=[address,storageKeys,{blockHash:h.parentHash,requireCanonical:true}];
        // The first response is verified even if it is the only retained item.
        await rpc(number+'/proof-0-0','eth_getProof',params,file('proof-0-0'),proof=>
          inspectEthereumStateProof(proof,{address,storageKeys,stateRoot:parent.stateRoot}));
      }
    }
    summary.status='COLLECTED_ONLY';
  } catch {
    summary.firstUnavailable=summary.observations.find(x=>x.status==='INCOMPLETE')?.key||'local prerequisite';
  }
  summary.end=stamp();
  save(join(log,'summary.json'),json(summary));
  return summary;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [opt,mode,dest,...rest]=process.argv.slice(2);
  assert(opt==='--online' && dest && !rest.length);
  const result=await collect(mode,dest);
  console.log(JSON.stringify(result));
  if(result.status!=='COLLECTED_ONLY')process.exitCode=2;
}
