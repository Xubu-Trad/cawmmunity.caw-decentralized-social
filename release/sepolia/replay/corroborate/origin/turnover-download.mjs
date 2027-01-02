// Fixed public period exercise only. Never read a checkpoint, name, archive,
// private network address or user choice in this collector.
import assert from 'node:assert/strict';
import {tree} from '../../beacon/header.mjs';
import {read} from './common-download.mjs';
import {routes} from './public-committee.mjs';
import {clock,stamp} from './collect.mjs';
import {chain,uint} from './common-window.mjs';

const period=1454;
const labels=['publicnode','lodestar'];
export async function beforeHandover(get=read,time=clock){
  const began=time(),limit=stamp(8192*(period+1));
  assert(uint(began)&&began>=stamp(8192*period)+15&&began+15<limit);
  const answers=await Promise.all(labels.map(async label=>{
    const path=routes[label][0]+'/eth/v1/beacon/light_client/';
    const list=await get(path+'updates?start_period='+period+'&count=1');
    assert(Array.isArray(list)&&list.length===1);
    const step=list[0],header=step.data.finalized_header.beacon;
    // A best light-client update may finalize a later epoch in the
    // outgoing period. This is evidence for the next roster only.
    const n=Number(header.slot),sig=Number(step.data.signature_slot);
    assert(step.version==='gloas'&&uint(n)&&uint(sig)&&n%32===0&&
      Math.floor(n/8192)===period&&Math.floor(sig/8192)===period&&n<sig&&stamp(sig)+15<=began);
    const root=tree(header);
    const base=await get(path+'bootstrap/'+root);
    assert(tree(base.data.header.beacon)===root);
    return {label,step,base};
  }));
  const end=time();
  assert(uint(end)&&began<=end&&end-began<=90&&end+15<limit);
  return {scope:'OUTGOING_PUBLIC_RECORD_ONLY',chain,period,began,end,answers};
}
