// Simulated local responses only. Never use as a source of external trust.
import {fileURLToPath} from 'node:url';
import {tree} from '../../beacon/header.mjs';
import {open,stamp,recover} from './collect.mjs';
const file=f=>fileURLToPath(new URL(f,import.meta.url));
const start=open(file('renewal/header.json'),'38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f').body;
const short=open(file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b');
const later=open(file('renewal/later.json'),'fb04425b9d25250a3534175d3968c7cd470660e8cf95a22056415fc8aaa90cd8');
const origin=open(file('renewal/origin.json'),'be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d');
const config=open(file('origins.json'),'eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648');
const point=await recover(origin,config,later.at,true);
const at=origin.began-7;
const head=String(Math.floor((at-stamp(0))/12));
const status={data:{head_slot:head,sync_distance:'0',is_syncing:false,is_optimistic:false,el_offline:false}};
const snapshot=(p)=>{
  const message=p.tip.data.finalized_header.beacon;
  // The proposer signature is deliberately inert. The independent signed finality
  // proof below has to match the derived header root, not this placeholder.
  return {execution_optimistic:false,finalized:true,data:{root:tree(message),canonical:true,
    header:{message,signature:'0x'+'00'.repeat(96)}}};
};
const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
const record={schema:'caw/sepolia/operator-observation/1',network:11155111,began:at,at,chain,
  before:status,after:status,first:snapshot(short),last:snapshot(short),selected:start};

export {file,start,short,later,origin,point,at,head,record,snapshot};
