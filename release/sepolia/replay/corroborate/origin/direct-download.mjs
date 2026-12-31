// Fixed public integration probe. Reuse the repository TLS reader and no wallet.
import {read,dwell} from './common-download.mjs';
import {routes} from './public-committee.mjs';
import {tree,readHeader} from '../../beacon/header.mjs';
import {period,age,chain} from './common-window.mjs';
import {stamp,clock,beacon} from './collect.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {checkEmpty,writePublicPair} from './public-pair.mjs';
export async function gatherStart(label,get=read,time=clock,margin=dwell){
  assert(Object.hasOwn(routes,label));
  const [consensus,rpc]=routes[label],began=time();
  const light=path=>get(consensus+'/eth/v1/beacon/light_client/'+path);
  const update=await light('finality_update'),arrived=time(),u=update.data;
  const tip=u.finalized_header,slot=Number(tip.beacon.slot),s=Number(u.signature_slot);
  const parent=tip.beacon.parent_root,root=tree(tip.beacon),id=tip.execution_block_hash;
  assert(age(slot,began,arrived,15)&&beacon(id)&&beacon(parent)&&Number.isSafeInteger(s)&&
    period(slot)===period(s)&&stamp(s)<=arrived);
  await margin();
  const seen=time();
  assert(seen-arrived>=16&&seen-arrived<=30&&stamp(s)<=seen-15&&
    period(s)===period(Math.floor((seen-stamp(0))/12)));
  const [steps,bootstrap,block,preceding]=await Promise.all([
    light('updates?start_period='+(period(slot)-2)+'&count=2'),light('bootstrap/'+root),
    get(rpc,{body:{id:1,jsonrpc:'2.0',method:'eth_getBlockByHash',params:[id,false]}}),
    get(consensus+'/eth/v1/beacon/headers/'+parent)]);
  assert(readHeader(preceding).root===parent&&block.jsonrpc==='2.0'&&block.id===1&&
    !Object.hasOwn(block,'error')&&block.result.hash===id&&tree(bootstrap.data.header.beacon)===root);
  const {transactions,uncles,withdrawals,totalDifficulty,size,...execution}=block.result;
  const end=time();
  assert(seen<=end&&age(slot,began,end,15));
  return {schema:'caw/sepolia/direct-finality/1',chain,label,began,arrived,seen,end,update,tip:bootstrap,execution,steps,preceding};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    process.umask(0o077);
    assert(process.argv.length===2);
    checkEmpty();
    const pair=await Promise.all(['publicnode','lodestar'].map(n=>gatherStart(n)));
    const [a,b]=pair.map(p=>tree(p.update.data.finalized_header.beacon));
    assert(a===b);
    const saved=writePublicPair('early',pair);
    const slot=Number(pair[0].update.data.finalized_header.beacon.slot);
    const stored=clock();
    assert(stored>=Math.max(...pair.map(p=>p.end))&&age(slot,Math.min(...pair.map(p=>p.began)),stored,15));
    console.log(JSON.stringify({scope:'UNVERIFIED_PUBLIC_EARLY',...saved,slot,stored}));
  }catch(e){console.error('INCOMPLETE. Do not use this pair. '+(e.code==='ERR_ASSERTION'?'inconsistent public data':e.code||'check services'));process.exitCode=2}
}
