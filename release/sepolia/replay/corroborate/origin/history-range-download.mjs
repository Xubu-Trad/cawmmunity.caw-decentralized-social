// Neutral public history capture. The same 32 epoch positions are
// requested on both routes. No saved point, user, file or URL is input.
// Kept separate from both timed observations and their outcomes.
import assert from 'node:assert/strict';
import {read,gatherWindows,dwell} from './common-download.mjs';
import {clock} from './collect.mjs';
import {chain,uint,keys,historyAddress} from './common-window.mjs';
import {routes} from './public-committee.mjs';

export async function ordinaryRange(get=read,time=clock,hold=dwell){
  const packets=await gatherWindows(get,time,hold,true);
  const began=Math.min(...packets.map(p=>p.began));
  return Promise.all(packets.map(async packet=>{
    const {label}=packet,tip=Number(packet.update.data.finalized_header.beacon.slot);
    const pages=[];
    for(let i=1;i<8;i++){
      const body={jsonrpc:'2.0',id:i,method:'eth_getProof',
        params:[historyAddress,keys(tip-i*128),{blockHash:packet.execution.hash,requireCanonical:true}]};
      const r=await get(routes[label][1],{body});
      assert(r.jsonrpc==='2.0'&&r.id===i&&!Object.hasOwn(r,'error')&&
        r.result?.storageProof?.length===8,'public proof page unavailable');
      pages.push(r.result);
    }
    const end=time();
    assert(uint(end)&&end>=packet.end&&end-began<=90);
    return {scope:'PUBLIC_HISTORY_PAGES_ONLY',chain,began,end,packet,pages};
  }));
}
