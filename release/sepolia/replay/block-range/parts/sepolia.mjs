// A transport check that needs no retained CAW trial. Use the same exact
// directory receiver as the trial. Never feed public data to funded replay.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {l1,profile,ethereumLedger} from '../../ledger-control/pins.mjs';
import {blocks,proofs} from './capture.mjs';
import {selectRange,selectProofs,Missing} from './join.mjs';

import {read,rpc} from '../../../observer/transport.mjs';
import {localArchive} from '../collect.mjs';

export function publicReader(via){
  if(via.startsWith('http://127.0.0.1:'))return localArchive(via);
  assert(['publicnode','tenderly','panda'].includes(via));
  return async(method,params)=>{
    assert(['eth_chainId','eth_getBlockByNumber','eth_getProof'].includes(method));
    if(via!=='tenderly')return rpc(method,params,via);
    const reply=await read('https://sepolia.gateway.tenderly.co',{jsonrpc:'2.0',id:1,method,params});
    assert(Object.keys(reply).sort().join()==='id,jsonrpc,result'&&reply.id===1&&reply.jsonrpc==='2.0'&&reply.result);
    return reply.result;
  };
}
const sha=x=>createHash('sha256').update(x).digest('hex');
const {height:last,hash,root}=l1;
const first=last-5;
const plan={height:last,targets:[
  profile.address,ethereumLedger.address,
  '0x0000f90827f1c53a10cb7a02335b175320002935',
  '0x000f3df6d732807ef1319fb7b8bb8522d0beac02'
]};
const dirs=folder=>['left','right','contracts','system'].map(s=>join(folder,s));
export async function take(folder,left,right,state){
  mkdirSync(folder,{mode:0o700});
  const [a,b,c,d]=dirs(folder);
  await blocks(left,first,first+2,a);
  await blocks(right,first+3,last,b);
  await proofs(state,plan,1,2,c);
  await proofs(state,plan,3,4,d);
}
export async function check(folder,decoder){
  const [a,b,c,d]=dirs(folder);
  const run=async folders=>{
    const {blocks,prior,root:checked,transactions,source}=await selectRange(decoder,first,last,hash,folders);
    assert.equal(checked,root);
    const paths=await selectProofs(decoder,last,checked,plan,source);
    return {first,last,hash,root,prior,transactions,blocksSha256:sha(blocks),nodesSha256:sha(paths),
      ...source.summary()};
  };
  const report=await run([b,d,a,c]);
  assert.equal(report.rejected,0);
  assert.deepEqual(report.parts.map(x=>[x.blocks,x.proofs]),[[3,0],[0,2],[3,0],[0,2]]);
  const {parts,...expected}=report;
  const {parts:other,...second}=await run([a,c,d,b]);
  assert.deepEqual(second,expected);
  const incomplete=[];
  for(const [exclude,role,at] of [[a,'block',first+2],[b,'block',last],[c,'account path',1],[d,'account path',3]]){
    await assert.rejects(run([a,b,c,d].filter(f=>f!==exclude)),
      err=>err instanceof Missing&&err.role===role&&err.at===at);
    incomplete.push({role,at});
  }
  return {scope:'SEPOLIA_SEGMENT_TRANSPORT_ONLY',...report,
    proofs:4,reverseOrderMatched:true,incomplete,applicationCalls:0,
    CAWTrialRecovered:false,liveFinality:false,separateCustodyProved:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,folder,...args]=process.argv.slice(2);
  try{
    assert(folder);
    if(mode==='fetch'){
      assert(args.length===3&&new Set(args).size===3);
      await take(folder,...args.map(publicReader));
      console.log('Unverified exports. Disconnect and run check.');
    }else{
      assert(mode==='check'&&args.length===1);
      console.log(JSON.stringify(await check(folder,args[0]),null,2));
    }
  }catch(e){
    console.error(e instanceof Missing?e.message:
      'INCOMPLETE. sepolia.mjs fetch NEW_DIR LEFT RIGHT STATE | check DIR DECODER');
    process.exitCode=1;
  }
}
