// Follow the ordinary signed head and prove all four public positions.
// The query set cannot be narrowed to a particular holder's earlier note.
import assert from 'node:assert/strict';
import {readHeader,tree,fields} from '../../beacon/header.mjs';
import {routes} from './public-committee.mjs';
import {age,chain,slots} from './common-window.mjs';
import {clock} from './collect.mjs';
import {read,dwell,gatherWindows,publicReason} from './common-download.mjs';
import {lookupRoots} from './first-sample.mjs';

const labels=['publicnode','lodestar'];
class BatchStop extends Error {}
export const batchReason=e=>e instanceof BatchStop?e.message:publicReason(e);

function targets(packets){
  assert.equal(packets.length,2);
  assert.deepEqual(packets.map(p=>p.label),labels);
  const [a,b]=packets.map(p=>p.update.data.finalized_header);
  const slot=Number(a.beacon.slot);
  assert(tree(a.beacon)===tree(b.beacon)&&a.execution_block_hash===b.execution_block_hash);
  const [one,two]=packets.map(lookupRoots);
  assert.deepEqual(one,two);
  assert.equal(new Set(one).size,4);
  return {roots:one,slot};
}

export function checkParents(slot,roots,headers){
  const positions=slots(slot);
  assert.equal(roots.length,4);
  assert.equal(headers.length,4);
  return headers.map((h,i)=>{
    const v=readHeader(h);
    assert.equal(v.root,roots[i]);
    // The requested timestamp contains the root of a parent. A parent
    // one slot earlier is a gap, never an occupied checkpoint.
    assert([0,1].includes(positions[i]-v.slot),'parent outside supported distance');
    return {slot:positions[i],actual:v.slot,root:v.root};
  });
}

async function part(get,label,index,kind,root){
  const path=kind==='header'?'headers/':'light_client/bootstrap/';
  try{
    return await get(routes[label][0]+'/eth/v1/beacon/'+path+root);
  }catch(error){
    throw new BatchStop([label,kind,index,publicReason(error)??'read failed'].join(' '));
  }
}

// No provider can offer a different header or a bootstrap for a gap.
// In the offline reader every occupied bootstrap must pass an SSZ check.
export function checkBatch(packets,batch){
  const {slot,roots}=targets(packets);
  assert(fields(batch,'chain scope end routes')&&batch.chain===chain&&
    batch.scope==='PUBLIC_OCCUPANCY_ONLY'&&batch.routes.length===2);
  const began=Math.min(...packets.map(p=>p.began));
  assert(age(slot,began,batch.end,15)&&packets.every(p=>p.end<=batch.end));
  const lists=batch.routes.map((group,i)=>{
    assert(fields(group,'label headers bootstraps')&&group.label===labels[i]);
    const rows=checkParents(slot,roots,group.headers);
    assert.equal(group.bootstraps.length,4);
    rows.forEach(({slot:expected,actual,root},k)=>{
      const b=group.bootstraps[k];
      if(expected!==actual)assert.equal(b,null,'gap cannot supply a bootstrap');
      else assert(b&&b.version==='gloas'&&tree(b.data.header.beacon)===root&&
        Number(b.data.header.beacon.slot)===expected,'required bootstrap differs');
    });
    return rows;
  });
  assert.deepEqual(lists[0],lists[1]);
  assert.deepEqual(batch.routes[0].bootstraps,batch.routes[1].bootstraps);
  assert(lists[0][1].slot===lists[0][1].actual,'starting slot absent');
  return lists[0];
}

export async function completeBatch(packets,get=read,time=clock){
  const {slot,roots}=targets(packets);
  const headers=await Promise.all(labels.map(label=>
    Promise.all(roots.map((root,i)=>part(get,label,i,'header',root)))));
  const matches=headers.map(h=>checkParents(slot,roots,h));
  assert.deepEqual(matches[0],matches[1]);
  // Every occupied slot gets the same request on both paths. A prior
  // observation is never an argument, filter, storage key or URL.
  const groups=await Promise.all(labels.map(async(label,j)=>({
    label,headers:headers[j],
    bootstraps:await Promise.all(matches[j].map(({slot,actual,root},i)=>
      slot===actual?part(get,label,i,'bootstrap',root):null))
  })));
  const batch={chain,scope:'PUBLIC_OCCUPANCY_ONLY',end:time(),routes:groups};
  checkBatch(packets,batch);
  return batch;
}

export async function currentBatch(get=read,time=clock,hold=dwell){
  const packets=await gatherWindows(get,time,hold,true);
  const batch=await completeBatch(packets,get,time);
  return {packets,batch};
}
