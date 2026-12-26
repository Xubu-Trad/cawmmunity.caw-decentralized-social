// Only for offline tests. Counterfactual client labels never leave the temporary test.
import {fileURLToPath} from 'node:url';
import {tree} from '../../beacon/header.mjs';
import {stamp,open,encode,hash} from './collect.mjs';
export const pins=[
  "corroboration/other-holder.json",
  "0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81",
  "renewal-check/publicnode.json",
  "c91ce804c52e52efa71694154bbcec1872cbc6aa8330d9dea60920ac7e480a2b",
  "renewal-check/tenderly.json",
  "3ba90695c58751d0cb67baad467f1211d6389c51306d7bd17985d7fe73fab562",
  "renewal-check/original.json",
  "767aac04fad5a021868fc6d0632b29b6a1fbc40e44307e30a20c999618efffa8",
  "renewal-check/advance.json",
  "b4c2ed0bda6f39ba1f1c7ff799ec68d6b5edec5fab796f4bf04dbed80d125c57"
];
export const file=p=>fileURLToPath(new URL(p,import.meta.url));
const input=i=>open(file(pins[i]),pins[i+1]);
export const id=x=>hash(encode(x));
export const historicalNow=1797859975;
export function capture(){
  return {peer:input(0),left:input(2),right:input(4),received:1797824934,error:15,
    local:false,prior:input(6),next:input(8),seal:null};
}
export function simulated(){
  const c=capture();
  c.local=true;c.error=1;
  c.prior.transitions=[];
  // Do not claim possession of another holder's original checkpoint.
  c.peer.checkpoint=id(c.prior);
  function place(row,label){
    row.peer=id(c.peer);row.source=label;
    const {at}=row;
    const status={data:{head_slot:String(Math.floor((at-stamp(0))/12)),sync_distance:'0',
      is_syncing:false,is_optimistic:false,el_offline:false}};
    const header=message=>({execution_optimistic:false,finalized:true,
      data:{root:tree(message),canonical:true,header:{message,signature:'0x'+'00'.repeat(96)}}});
    const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
      genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
    const first=header(c.next.frame.tip.data.finalized_header.beacon);
    row.client={schema:'caw/sepolia/operator-observation/1',network:11155111,chain,
      at,began:at,before:status,after:status,first,last:first,
      selected:header(c.next.start.data.header.beacon)};
  }
  place(c.left,'holder-a');place(c.right,'holder-b');
  return c;
}
