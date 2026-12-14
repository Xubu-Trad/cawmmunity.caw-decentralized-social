// Optional only. No provider may choose or replace either pin.
// node corroborate.mjs --online BEACON_ROOT EXECUTION_HASH LINK_FILE BEACON_ORIGIN RPC1_ORIGIN RPC2_ORIGIN
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot,source} from './acquire.mjs';
import {verifyLink,decode} from './anchor.mjs';
import {read} from '../../observer/transport.mjs';
import {startCommittee} from '../../observer/finality.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete checkpoint corroboration');};
const now=()=>Math.floor(Date.now()/1000);
const quantity=n=>'0x'+n.toString(16);

async function executionView(origin,{route:[height],execution,beacon,checkpoint}){
  let id=0;
  async function rpc(method,params){
    const reply=await read(origin,{id:++id,jsonrpc:'2.0',method,params});
    check(reply.id===id && reply.jsonrpc==='2.0' && reply.result && Object.keys(reply).length===3);
    return reply.result;
  }
  check(await rpc('eth_chainId',[])==='0xaa36a7');
  const get=key=>rpc('eth_getBlockByNumber',[key,false]);
  const limits={now:now(),maxAgeSeconds:now(),maxFutureSeconds:0};
  const finalized=verifySepoliaHeader(await get('finalized'),limits);
  check(finalized.number>=height+2);
  const hashes=[];
  // Gloas commits the parent execution hash. Check the next two slots by
  // height, including the child's EIP-4788 commitment to the pinned beacon.
  for(let i=0;i<3;i++){
    const number=height+i;
    const raw=await get(quantity(number));
    const header=verifySepoliaHeader(raw,{...limits,number});
    check(header.timestamp===1655733600+12*(checkpoint+i-1));
    check(i===0?header.hash===execution:header.parentHash===hashes[i-1]);
    if(i===2)check(raw.parentBeaconBlockRoot===beacon);
    hashes.push(header.hash);
  }
  check(finalized.number>height+2 || finalized.hash===hashes[2]);
  return {origin,reportedFinalizedHeight:finalized.number,reportedFinalizedHash:finalized.hash,hashes};
}

export async function corroborate([mode,beacon,execution,file,...origins]){
  check(mode==='--online' && origins.length===3);
  const [consensus,first,second]=origins.map(source);
  check(new Set(origins).size===3);
  const link=await verifyLink(beacon,execution,file);
  const {checkpoint,route:[height]}=link;
  const response=await read(consensus+'/eth/v1/beacon/headers/'+checkpoint);
  check(response.execution_optimistic===false && response.finalized===true &&
    response.data.canonical===true && response.data.root===beacon);
  // Re-hash the returned message under the original external pin and branch.
  const {bootstrap}=decode(snapshot(file));
  const header=bootstrap.data.header;
  check(header.execution_block_hash===execution);
  header.beacon=response.data.header.message;
  check(startCommittee(beacon,bootstrap).base===checkpoint);
  const views=await Promise.all([first,second].map(url=>executionView(url,link)));
  const [a,b]=views;
  check(a.hashes.every((hash,i)=>hash===b.hashes[i]));
  if(a.reportedFinalizedHeight===b.reportedFinalizedHeight)
    check(a.reportedFinalizedHash===b.reportedFinalizedHash);
  return {scope:'HISTORICAL_SEPOLIA',chainId:11155111,observedAt:now(),checkpoint,beacon,execution,
    consensus,beaconReportedCanonical:true,beaconReportedFinalized:true,beaconReportedOptimistic:false,
    heights:[height,height+1,height+2],views,adjacentHeadersVerified:true,
    externalPinsCorroborated:true,initialTrustEstablished:false,operatorIndependenceEstablished:false,
    providerFinalityVerified:false,signingEnabled:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    console.log(JSON.stringify(await corroborate(process.argv.slice(2)),null,2));
  }catch{
    console.error('INCOMPLETE. Check both external pins, the history link, and three distinct HTTPS origins.');
    process.exitCode=1;
  }
}
