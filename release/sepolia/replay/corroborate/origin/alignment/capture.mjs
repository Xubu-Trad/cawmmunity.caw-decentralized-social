// Fixed public diagnostic endpoints. No filenames, roots, heights or account
// data are accepted. A public service can see the requester's network address.
// Never run this alongside a private observation or publish a private file.
import {read} from '../../../../observer/transport.mjs';
import {verifySepoliaHeader} from '../../../../observer/headers.mjs';
import {createHash} from 'node:crypto';
import {writeFileSync,readdirSync,lstatSync} from 'node:fs';
import {report} from '../completion.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const chain=11155111,clock=()=>Math.floor(Date.now()/1000);
const urls=[
  ['https://ethereum-sepolia-beacon-api.publicnode.com','https://ethereum-sepolia-rpc.publicnode.com'],
  ['https://lodestar-sepolia.chainsafe.io','https://sepolia.gateway.tenderly.co']
];
const paths=['/eth/v1/beacon/headers/finalized','/eth/v1/beacon/states/head/finality_checkpoints',
  '/eth/v1/beacon/light_client/finality_update','/eth/v1/beacon/light_client/updates?start_period=1455&count=1'];

export async function route(i,get=read){
  const [base,rpc]=urls[i],began=clock();
  const item=async k=>{const value=await get(base+paths[k]);return {at:clock(),value}};
  // Look at native head status first. Never choose an earlier epoch to match
  // proof availability, or select a different provider after a disagreement.
  const head=await item(1),header=await item(0),finality=await item(2);
  const update=await item(3);
  const call=async(method,params,id)=>{
    const o=await get(rpc,{method,params,id,jsonrpc:'2.0'});
    assert(o.id===id&&o.jsonrpc==='2.0'&&o.result&&!('error' in o));
    return o.result;
  };
  assert.equal(await call('eth_chainId',[],1),'0xaa36a7');
  const {transactions,withdrawals,uncles,totalDifficulty,size,...execution}=
    await call('eth_getBlockByNumber',['finalized',false],2);
  const end=clock();
  verifySepoliaHeader(execution,{now:end,maxAgeSeconds:1800,maxFutureSeconds:0});
  return {route:i,began,head,header,finality,update,execution,end};
}

async function capture(){
  assert.equal(process.argv.length,2);
  assert.deepEqual(readdirSync('.'),[]);
  const here=lstatSync('.');
  if(process.platform==='linux')assert(here.isDirectory()&&here.uid===process.getuid()&&!(here.mode&0o022));
  assert.equal(Math.floor((clock()-1655733600)/(12*8192)),1456,'outside this historical interval');
  const responses=await Promise.all([route(0),route(1)]);
  const data=Buffer.from(JSON.stringify({scope:'PUBLIC_SAMPLE_ONLY',chain,responses})+'\n');
  assert(data.length<524288);
  writeFileSync('routes.json',data,{flag:'wx',mode:0o600,flush:true});
  const digest=createHash('sha256').update(data).digest('hex');
  return 'Public sample saved. No checkpoint accepted. Priority 1 recovery on hold. '+digest;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await report(capture,'INCOMPLETE. No checkpoint accepted. Priority 1 recovery on hold.');
}
