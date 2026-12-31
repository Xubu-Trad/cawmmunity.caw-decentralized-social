// After-cutoff diagnostic. The execution number was committed to GitHub
// before the original stop. Neither the starting root nor a name is input.
import assert from 'node:assert/strict';
import {read,gatherWindows,dwell} from './common-download.mjs';
import {clock} from './collect.mjs';
import {routes} from './public-committee.mjs';
import {chain} from './common-window.mjs';
import {word} from '../../../observer/state.mjs';

const height=12451924;
const address='0x0000f90827f1c53a10cb7a02335b175320002935';

export async function laterHistory(get=read,time=clock,hold=dwell){
  const began=time();
  assert(began>1798760040);
  const packets=await gatherWindows(get,time,hold,true);
  const answers=await Promise.all(packets.map(async packet=>{
    const slot=Number(packet.update.data.finalized_header.beacon.slot);
    assert([11918816,11918848].includes(slot));
    const n=Number(packet.execution.number);
    assert(n>height+1&&n-height<8191);
    const body={jsonrpc:'2.0',method:'eth_getProof',id:1,
      params:[address,[word(height%8191),word((height+1)%8191)],
        {blockHash:packet.execution.hash,requireCanonical:true}]};
    const a=await get(routes[packet.label][1],{body});
    assert(a.jsonrpc==='2.0'&&a.id===1&&a.result&&!Object.hasOwn(a,'error'));
    const child=await get(routes[packet.label][1],{body:{jsonrpc:'2.0',id:1,method:'eth_getBlockByNumber',
      params:['0x'+(height+1).toString(16),false]}});
    assert(child.jsonrpc==='2.0'&&child.id===1&&child.result&&!Object.hasOwn(child,'error'));
    const {transactions,uncles,withdrawals,totalDifficulty,size,...next}=child.result;
    return {scope:'HISTORICAL_DESCENDANT_ONLY',chain,began,packet,blocks:a.result,next,end:time()};
  }));
  for(const row of answers)assert(row.end>=row.packet.end&&row.end-began<=90);
  return answers;
}
