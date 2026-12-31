// Public responses only. Never connect or infer a cause for an earlier refusal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {reproduceFirst,readStop} from './rejoin/replay.mjs';
import {stamp} from './collect.mjs';
import {routes} from './public-committee.mjs';
import {gatherWindow,gatherWindows,pairedHeads,publicReason} from './common-download.mjs';
import {gatherStarts} from './direct-download.mjs';

const labels=['publicnode','lodestar'];
function sample(name,early=false){
  return JSON.parse(readFileSync(new URL('./direct-example/'+name+(early?'-early':'')+'.json',import.meta.url)));
}
const packet=sample('publicnode'),slot=+packet.update.data.finalized_header.beacon.slot;
const sig=+packet.update.data.signature_slot,base=stamp(slot);
const times=(...values)=>()=>values.shift();
const only=reason=>e=>publicReason(e)===reason;
async function refused(reason,change=()=>{},start=packet.arrived,end=start){
  const value=structuredClone(packet.update);
  change(value.data);
  let gets=0,holds=0;
  await assert.rejects(gatherWindow('publicnode',async()=>{gets++;return value},
    times(start,end),async()=>{holds++},true),only(reason));
  assert.deepEqual([gets,holds],[1,0]);
}

test('distinguish an unsupported finalized slot, a malformed signature and a future signature at arrival',async()=>{
  for(const value of ['','1e7','/local/secret',null,'01',{},'122233344455566']){
    await refused('invalid finalized slot',u=>u.finalized_header.beacon.slot=value);
    await refused('invalid signature slot',u=>u.signature_slot=value);
  }
  await refused('finalized slot outside supported boundaries',u=>u.finalized_header.beacon.slot=String(slot-1));
  await refused('future signature at arrival',undefined,stamp(sig)-1);
  await refused('signature outside finalized period',u=>u.signature_slot=String(slot));
  assert.equal(publicReason(new Error('untrusted response')),null);
});

test('never retime a reversed, slow, premature or expired public read',async()=>{
  await refused('invalid arrival clock',undefined,NaN);
  await refused('clock reversed during public read',undefined,packet.arrived,packet.arrived-1);
  await refused('public read exceeded 90 seconds',undefined,packet.arrived,packet.arrived+91);
  await refused('finalized slot too recent at start',undefined,base+14);
  await refused('finalized slot expired at arrival',undefined,base+1785);
  const a=stamp(sig);
  await assert.rejects(pairedHeads(async()=>packet.update,times(a-75,a-75,a,a,a+16,a+16),async()=>{},true),
    only('public head outside age bound'));
});

test('arrival, maximum duration and expiry margins still have their original inclusive and exclusive edges',async()=>{
  for(const [begin,end] of [[stamp(sig),stamp(sig)],[stamp(sig)-74,stamp(sig)],[stamp(sig)-75,stamp(sig)+15],[base+1784,base+1784]]){
    const held=end===stamp(sig),capture=held?async()=>{}:null;
    const timesSeen=held?[begin,begin,end,end,end+16,end+16]:[begin,begin,end,end];
    const pair=await pairedHeads(async()=>packet.update,times(...timesSeen),capture,true);
    assert(pair.every(v=>v.began===begin&&v.arrived===end&&v.seen===(held?end+16:end)));
  }
});

async function deniedPair(mode,variant,reason){
  const calls=[];
  const at=packet.arrived;
  const get=async url=>{
    calls.push(url);
    const n=labels.find(label=>url.startsWith(routes[label][0]+'/'));
    assert(n&&url.endsWith('/finality_update'));
    const data=sample(n).update;
    if(n==='lodestar')variant(data.data);
    return data;
  };
  const clock=times(at,at,at,at,at+16,at+16);
  await assert.rejects(mode(get,clock,async()=>{},true),only(reason));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,labels.map(n=>routes[n][0]+'/eth/v1/beacon/light_client/finality_update'));
}
test('neither path may ask for secondary data if the other head fails or disagrees',async()=>{
  for(const mode of [gatherWindows,gatherStarts]){
    await deniedPair(mode,u=>u.signature_slot=String(sig+20),'future signature at arrival');
    await deniedPair(mode,u=>u.finalized_header.beacon.slot=String(slot-1),'finalized slot outside supported boundaries');
    await deniedPair(mode,u=>u.finalized_header.beacon.state_root='0x'+'ab'.repeat(32),'different finalized heads');
    await deniedPair(mode,u=>u.finalized_header.execution_block_hash='0x'+'fe'.repeat(32),'different finalized heads');
  }
});

test('a failed route cannot leave the other one fetching proofs after a delay',async()=>{
  for(const mode of [gatherWindows,gatherStarts]){
    let calls=0,release;
    const held=new Promise(resolve=>{release=resolve});
    const get=async url=>{
      calls++;
      if(url.startsWith(routes.lodestar[0]))throw new Error('synthetic outage');
      return packet.update;
    };
    const n=packet.arrived;
    await assert.rejects(mode(get,times(n,n,n,n+16),()=>held,true),/synthetic outage/);
    release();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(calls,2);
  }
});

test('the two joined heads must fit within a single ninety second period',async()=>{
  const n=packet.arrived;
  await assert.rejects(pairedHeads(async()=>packet.update,times(n,n+75,n,n+75,n+16,n+91),async()=>{},true),
    only('public pair exceeded 90 seconds'));
});

test('both collectors keep the original response format when two public headers agree',async()=>{
  for(const early of [false,true]){
    const inputs=labels.map(n=>sample(n,early)),at=Math.max(...inputs.map(p=>p.arrived));
    const calls=[];
    const get=async(url,{body}={})=>{
      const i=labels.findIndex(n=>routes[n].some(s=>url.startsWith(s)));
      assert(i!==-1);const p=inputs[i];
      calls.push(body?.method||new URL(url).pathname.split('/').at(-1));
      if(body)return {jsonrpc:'2.0',id:1,result:body.method==='eth_getProof'?p.proof:p.execution};
      if(url.includes('/headers/'))return p.preceding;
      return url.endsWith('/finality_update')?p.update:url.includes('/updates?')?p.steps:p.tip;
    };
    const mode=early?gatherStarts:gatherWindows;
    const out=await mode(get,times(at,at,at,at,at+16,at+16,at+17,at+17),async()=>{},true);
    assert.deepEqual(out,inputs.map(p=>({...p,began:at,arrived:at,seen:at+16,end:at+17})));
    assert.deepEqual(calls.slice(0,2),['finality_update','finality_update']);
    assert.equal(calls.filter(s=>s==='eth_getProof').length,early?0:2);
  }
});

test('the public return with the earlier bootstrap absent proves only its first observed point',()=>{
  const result=reproduceFirst();
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.equal(result.rotations,2);
  assert.equal(result.first.slot,11918368);
  assert.equal(result.first.height,12451551);
  assert.equal(result.first.root,'0xe20cf37e1e97fc19addde408b6149ae8e45c8f472f2c64c788a8df6391fa1801');
  assert.equal(result.unconfirmedLaterSlot,11918432);
  assert.equal(result.checkedAt,null);
  assert.equal(result.historyCheckCompleted,false);
  assert(!result.originalBootstrapRequired&&!result.initialTrustEstablished&&!result.releaseEnabled);
});

test('a surviving stop record cannot stand in for unsaved proofs or establish the specific timing fault',()=>{
  const report=readStop();
  assert.equal(report.message,'INCOMPLETE. future or stale response');
  assert.equal(report.rawRejectedResponseAvailable,false);
  assert.equal(report.exactCause,null);
  const command=fileURLToPath(new URL('rejoin/replay.mjs',import.meta.url));
  for(const mode of [['result'],['current'],[],['first','extra']]){
    const out=spawnSync(process.execPath,[command,...mode],{encoding:'utf8',timeout:15000});
    assert.equal(out.status,2);
    assert.equal(out.stdout,'');
    assert.equal(out.stderr,mode[0]==='result'?
      'INCOMPLETE. No later packets saved. Original timing reason unknown.\n':'INCOMPLETE. No historical comparison.\n');
  }
});
