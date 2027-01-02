// Transport tests use real historical parent responses with stubbed
// bootstraps. They exercise request scope, never admission of a checkpoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import {routes} from './public-committee.mjs';
import {stamp} from './collect.mjs';
import {historicalMaterial} from './first-archive.mjs';
import {readLater} from './first-cross.mjs';
import {checkHttp,publicReason} from './common-download.mjs';
import {checkParents,checkBatch,batchReason,completeBatch} from './occupied.mjs';
import {lookupRoots} from './first-sample.mjs';

function sample(){
  const {reports}=historicalMaterial(),target=11918784;
  const packets=reports.map(({label,proof})=>{
    const {packet:p}=readLater(label);
    p.update.data.finalized_header.beacon.slot=String(target);
    p.proof=proof;
    return p;
  });
  const calls=[[],[]];
  const get=async(url,options)=>{
    assert.equal(options,undefined);
    const i=reports.findIndex(v=>url.startsWith(routes[v.label][0]+'/eth/v1/beacon/'));
    assert(i>=0);
    const root=url.split('/').at(-1);
    assert.match(root,/^0x[0-9a-f]{64}$/);
    const v=reports[i].headers.find(h=>h.data.root===root);
    assert(v);
    calls[i].push(url.replace(routes[reports[i].label][0],''));
    if(url.endsWith('/headers/'+root))return v;
    assert(url.endsWith('/bootstrap/'+root));
    return {version:'gloas',data:{header:{beacon:v.data.header.message}}};
  };
  const time=()=>Math.max(...packets.map(p=>p.end));
  return {packets,reports,calls,get,time,target};
}

test('lookup eligibility is determined by every proved header, not a private choice',async()=>{
  const {packets,calls,get,time}=sample();
  const batch=await completeBatch(packets,get,time);
  assert.deepEqual(checkBatch(packets,batch).map(s=>s.slot-s.actual),[0,0,0,1]);
  const keys=lookupRoots(packets[0]);
  const expected=[...keys.map(k=>'/eth/v1/beacon/headers/'+k),
    ...keys.slice(0,3).map(k=>'/eth/v1/beacon/light_client/bootstrap/'+k)];
  assert.deepEqual(calls,[expected,expected]);
  assert(batch.routes.every(g=>g.bootstraps[3]===null));
});

test('missing, late or mismatched records and a substitute for an unoccupied position are all refused',async()=>{
  const {packets,get,time,target}=sample();
  const good=await completeBatch(packets,get,time);
  for(const edit of [
    a=>a.routes.reverse(),a=>a.end=stamp(target)+1785,
    a=>a.routes[0].headers.pop(),a=>a.routes[0].headers[3]=a.routes[0].headers[2],
    a=>a.routes[1].headers[1].execution_optimistic=true,
    a=>a.routes[1].headers[0].finalized=false,
    a=>a.routes[0].bootstraps[3]=a.routes[0].bootstraps[1],
    a=>a.routes[0].bootstraps[0]=null,
    a=>a.routes[1].bootstraps[0].data.extra='different',
    a=>a.routes[0].bootstraps[0].version='unknown',
    a=>a.routes[1].bootstraps[2]=a.routes[0].bootstraps[1]
  ]){
    const v=structuredClone(good);edit(v);assert.throws(()=>checkBatch(packets,v));
  }
  const roots=lookupRoots(packets[0]);
  assert.throws(()=>checkParents(target+32,roots,good.routes[0].headers));
  packets[1].proof.storageProof.pop();
  await assert.rejects(completeBatch(packets,get,time));
});

test('an interruption cannot return a partial batch or reflect provider text',async()=>{
  for(const stage of ['headers','bootstrap']){
    const {packets,get,time,calls}=sample();
    const f=async url=>{
      if(url.startsWith(routes.publicnode[0])&&url.includes('/'+stage+'/')){
        if(stage==='headers')throw Error('untrusted service detail');
        checkHttp(404);
      }
      return get(url);
    };
    await assert.rejects(completeBatch(packets,f,time),e=>batchReason(e)===(
      stage==='headers'?'publicnode header 0 read failed':'publicnode bootstrap 0 HTTP 404'));
    if(stage==='headers')assert(calls.flat().every(url=>!url.includes('/bootstrap/')));
  }
});

test('HTTP refusal reasons distinguish status and encoding, with no raw header, path or body',()=>{
  assert.equal(checkHttp(200),undefined);
  for(const [n,encoding,why] of [[200,'gzip','unexpected content encoding'],
    [200,'','unexpected content encoding'],[302,'untrusted redirect','HTTP 302'],
    [404,undefined,'HTTP 404'],[503,undefined,'HTTP 503'],
    ['private',null,'invalid HTTP status'],[650,'text','invalid HTTP status']]){
    assert.throws(()=>checkHttp(n,encoding),e=>publicReason(e)===why);
  }
});
