// Disposable public software example only. No participant inputs, wallet,
// paths, server configuration or user-supplied network addresses. Keep this
// collector separate from the offline software and all private files.
import assert from 'node:assert/strict';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {tree} from '../../beacon/header.mjs';
import {outsidePeers} from './outside-return.mjs';
import {routes} from './public-committee.mjs';
import {clock,beacon,stamp,encode,hash} from './collect.mjs';
import {age,chain,checkPublicHead,keys} from './common-window.mjs';
import {read,dwell,gatherWindows} from './common-download.mjs';

export async function publicBeacon(get=read,time=clock){
  const [base,pin]=outsidePeers[1],began=time();
  const state=await get(base+'/eth/v1/beacon/states/head/finality_checkpoints',{pin});
  const end=time(),final=state.data.finalized;
  const slot=32*Number(final.epoch),root=final.root;
  checkPublicHead(state,{slot,root});
  assert(age(slot,began,end,15));
  return {scope:'PUBLIC_BEACON_ONLY',chain,began,end,state};
}

export async function publicExecution(get=read,time=clock){
  // An ordinary finalized execution reading, independent of the requested
  // beacon slot. Never submit a beacon root or a transaction to this route.
  const began=time(),url='https://sepolia.drpc.org';
  let id=0;
  async function rpc(method,params){
    const value=await get(url,{body:{jsonrpc:'2.0',id:++id,method,params}});
    assert(value.jsonrpc==='2.0'&&value.id===id&&Object.hasOwn(value,'result')&&
      !Object.hasOwn(value,'error'));
    return value.result;
  }
  async function header(){
    assert.equal(await rpc('eth_chainId',[]),'0xaa36a7');
    assert.equal(await rpc('eth_syncing',[]),false);
    const {transactions,withdrawals,uncles,totalDifficulty,size,...block}=
      await rpc('eth_getBlockByNumber',['finalized',false]);
    verifySepoliaHeader(block,{now:time(),maxAgeSeconds:1785,maxFutureSeconds:0});
    return block;
  }
  const block=await header(),repeat=await header(),end=time();
  assert.deepEqual(block,repeat);
  const slot=Number(block.slotNumber),target=(Math.floor(slot/32)+1)*32;
  assert([1,2].includes(target-slot)&&age(target,began,end,15));
  return {scope:'PUBLIC_EXECUTION_ONLY',chain,began,end,block,repeat};
}

// Request all four roots from the same service that furnished that
// route's data. No private note, earlier receipt or chosen row is read.
export function lookupRoots(packet){
  return rootPositions(Number(packet.update.data.finalized_header.beacon.slot),packet.proof);
}

export function rootPositions(slot,proof){
  const positions=keys(slot),values=new Map();
  assert.equal(proof.storageProof.length,8);
  for(const item of proof.storageProof){
    for(const word of [item.key,item.value])assert(typeof word==='string'&&/^0x[0-9a-f]{1,64}$/.test(word));
    const key=BigInt(item.key);
    assert(!values.has(key));
    values.set(key,item.value);
  }
  return [0,1,2,3].map(i=>{
    assert.equal(BigInt(values.get(BigInt(positions[2*i]))),BigInt(stamp(slot-32*(i+1)+1)));
    const root='0x'+values.get(BigInt(positions[2*i+1])).slice(2).padStart(64,'0');
    assert(beacon(root));
    return root;
  });
}

export async function publicProofs(get=read,time=clock,hold=dwell){
  const packets=await gatherWindows(get,time,hold,true);
  const found=packets.map(lookupRoots);
  assert.deepEqual(found[0],found[1]);
  assert.equal(new Set(found[0]).size,4);
  const groups=await Promise.all(packets.map(async(p,i)=>{
    const url=routes[p.label][0]+'/eth/v1/beacon/light_client/bootstrap/';
    return Promise.all(found[i].map(async root=>{
      const v=await get(url+root);
      assert(tree(v.data.header.beacon)===root);
      return v;
    }));
  }));
  const end=time(),slot=Number(packets[0].update.data.finalized_header.beacon.slot);
  assert(age(slot,Math.min(...packets.map(p=>p.began)),end,15)&&
    packets.every(p=>p.end<=end));
  // Retain just the common two-epoch comparison. Other public bootstrap
  // responses contribute no evidence about the slot they occupied.
  assert.deepEqual(groups[0][1],groups[1][1]);
  return {packets,bootstrap:groups[0][1],notice:{scope:'PUBLIC_BATCH_ONLY',chain,end,
    queried:found,hashes:groups.map(group=>group.map(value=>hash(encode(value))))}};
}
