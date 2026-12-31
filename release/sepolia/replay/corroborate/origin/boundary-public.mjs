// Public collector. Two requests per route follow only the UTC rotation
// schedule. No local observation, participant, file or chosen slot is read.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {checkEmpty,writePublicPair} from './public-pair.mjs';
import {read} from './common-download.mjs';
import {routes} from './public-committee.mjs';
import {readHeader,tree,fields} from '../../beacon/header.mjs';
import {clock,stamp,encode} from './collect.mjs';
import {uint,chain,period,boundary} from './common-window.mjs';

export function scheduledSlot(time){
  assert(uint(time));
  const at=t=>period(Math.floor((t-stamp(0))/12));
  const current=at(time-15);
  assert(at(time+15)===current,'ambiguous period');
  const slot=(current-2)*8192;
  assert(boundary(slot));
  return slot;
}
export function checkPacket(p,label){
  assert(fields(p,'schema chain label began end header bootstrap')&&
    p.schema==='caw/sepolia/boundary-public/1'&&p.chain===chain&&
    Object.hasOwn(routes,label)&&p.label===label);
  const {slot,root,message}=readHeader(p.header);
  assert(slot===scheduledSlot(p.began)&&slot===scheduledSlot(p.end)&&p.began<=p.end&&p.end-p.began<=90);
  assert(p.bootstrap.version==='gloas'&&tree(p.bootstrap.data.header.beacon)===root);
  assert.deepEqual(p.bootstrap.data.header.beacon,message);
  assert(encode(p.bootstrap).length<=131072);
  return {slot,root};
}

export async function getBoundary(label,get=read,now=clock){
  assert(Object.hasOwn(routes,label));
  const began=now(),slot=scheduledSlot(began),url=routes[label][0]+'/eth/v1/beacon/';
  const header=await get(url+'headers/'+slot);
  const point=readHeader(header);
  assert(point.slot===slot);
  const bootstrap=await get(url+'light_client/bootstrap/'+point.root);
  const packet={schema:'caw/sepolia/boundary-public/1',chain,label,began,end:now(),header,bootstrap};
  checkPacket(packet,label);
  return packet;
}

export function matchPackets(a,b){
  const first=checkPacket(a,'publicnode');
  assert.deepEqual(first,checkPacket(b,'lodestar'));
  assert(Math.max(a.end,b.end)-Math.min(a.began,b.began)<=90);
  assert.deepEqual(a.bootstrap,b.bootstrap);
  return first;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    process.umask(0o077);
    assert(process.argv.length===2);
    checkEmpty();
    const packets=await Promise.all(['publicnode','lodestar'].map(label=>getBoundary(label)));
    const point=matchPackets(...packets);
    const saved=writePublicPair('boundary',packets);
    const finish=clock();
    assert(finish>=Math.max(...packets.map(p=>p.end))&&scheduledSlot(finish)===point.slot);
    console.log(JSON.stringify({scope:'PUBLIC_DOWNLOAD_ONLY',point,...saved}));
  }catch{
    console.error('INCOMPLETE. Do not use this download.');
    process.exitCode=2;
  }
}
