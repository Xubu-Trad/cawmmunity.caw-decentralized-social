// Historical diagnostic after a failed batch. A fixed, already public
// execution header determines all four positions. No old beacon reading,
// name, runtime parameter, correspondence or wallet enters these requests.
import assert from 'node:assert/strict';
import {read} from './common-download.mjs';
import {clock} from './collect.mjs';
import {chain,keys,historyAddress} from './common-window.mjs';
import {routes} from './public-committee.mjs';
import {rootPositions} from './first-sample.mjs';
import {readHeader} from '../../beacon/header.mjs';

const hash='0xa16e61d029ef4cc8873192535d6b052329ac8349778cb0e446ae5cca1b6d5b9f';
const slot=11918784;
const cutoff=1798760025;
export async function historySample(get=read,time=clock){
  const began=time();
  assert(began>cutoff);
  async function route(label){
    const [beacon,rpc]=routes[label];
    const body={jsonrpc:'2.0',id:1,method:'eth_getProof',params:[
      historyAddress,keys(slot),{blockHash:hash,requireCanonical:true}
    ]};
    const r=await get(rpc,{body});
    assert(r.jsonrpc==='2.0'&&r.id===1&&!Object.hasOwn(r,'error')&&r.result);
    const proof=r.result;
    const roots=rootPositions(slot,proof);
    assert.equal(new Set(roots).size,4);
    const headers=await Promise.all(roots.map(async root=>{
      const h=await get(beacon+'/eth/v1/beacon/headers/'+root);
      assert.equal(readHeader(h).root,root);
      return h;
    }));
    return {label,proof,headers};
  }
  const reports=await Promise.all(['publicnode','lodestar'].map(route));
  const end=time();
  assert(began<=end&&end-began<=90);
  return {scope:'POST_CUTOFF_EXECUTION_PATHS_ONLY',chain,began,end,reports};
}
