// Public control only. The two operator records and their timestamps are
// invented. Both reuse the same EIP-4788 proof. No second node is claimed.
import {tree} from '../../beacon/header.mjs';
import {stamp,hash,encode} from './collect.mjs';
import {provenance,freeze} from './entry-proof.mjs';

const pin=k=>String(k).repeat(64);
export async function example(origin,header,follow){
  const t=origin.began,error=15,at=t-34;
  const policy={schema:'caw/sepolia/entry-policy/1',network:11155111,purpose:'example',
    at:t-200,excluded:[pin(1),pin(2)],
    a:{method:'held-checkpoint',received:t-7000,record:pin(3),controls:[pin(4),pin(5)]},
    b:{method:'genesis',received:t-8000,record:pin(6),controls:[pin(7),pin(8)]}};
  const profile=provenance(policy,false);
  const message=follow.tip.data.finalized_header.beacon;
  const first={execution_optimistic:false,finalized:true,data:{canonical:true,root:tree(message),
    header:{message,signature:'0x'+'00'.repeat(96)}}};
  const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
    genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
  function station(i){
    const began=t-80+i,head_slot=String(Math.floor((began-stamp(0))/12));
    const status={data:{head_slot,sync_distance:'0',is_syncing:false,is_optimistic:false,el_offline:false}};
    const client={schema:'caw/sepolia/operator-observation/1',network:11155111,
      began:began+1,at:began+3,chain,before:status,after:status,first,last:first,selected:header.body};
    return structuredClone({schema:'caw/sepolia/entry-observation/1',network:11155111,policy:profile,
      side:'ab'[i],began,at:began+4,head:origin.headers[i],proof:origin.proof,client});
  }
  const a=station(0),b=station(1),now=follow.at+5;
  const lock=await freeze(policy,a,b,error,at,now,false);
  const proof={schema:'caw/sepolia/entry-finality/1',lock:hash(encode(lock)),began:t,
    start:follow.start,frame:{at:follow.at,tip:follow.tip,execution:follow.execution},transitions:follow.steps};
  return {policy,a,b,lock,proof,now,error};
}
