// Read a finalized canonical header from a third locally chosen origin.
// A stored response alone cannot authenticate who supplied it or when.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {source} from '../../independent/acquire.mjs';
import {open,hash,encode,clock,digest,store,pinned,policy,timely,recover} from './collect.mjs';

export function distinct(origins,peer){
  assert(peer.schema==='caw/sepolia/header-source/1'&&peer.network===11155111&&
    source(peer.origin)&&digest(peer.spki),'Sepolia beacon source');
  assert(policy(origins).peers.every(p=>p.origin!==peer.origin&&p.spki!==peer.spki),
    'different host and key required');
}
export function match(point,origins,peer,record,when,historical=false){
  distinct(origins,peer);
  const {at,began,body}=record;
  assert(record.schema==='caw/sepolia/finalized-header/1'&&record.policy===hash(encode(peer))&&
    Number.isSafeInteger(began)&&began>=point.at&&began<=at&&at-began<=30&&at<=when,'third origin and time');
  timely(point.slot,at,historical?at:when);
  assert(body.finalized===true&&body.execution_optimistic===false&&body.data.canonical===true&&
    body.data.root===point.root&&body.data.header.message.slot===String(point.slot),'header conflict');
  return body.data.header.message;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,config,id,path,decision,policyFile,key,dest,...extra]=process.argv.slice(2);
    assert(mode==='--online'&&dest&&!extra.length);
    const peers=open(config,id,4096),peer=open(policyFile,key,4096);
    distinct(peers,peer);
    const point=await recover(open(path,decision),peers,clock());
    const began=clock(),body=await pinned(peer,'/eth/v1/beacon/headers/'+point.slot);
    const record={schema:'caw/sepolia/finalized-header/1',policy:hash(encode(peer)),began,at:clock(),body};
    match(point,peers,peer,record,clock());
    console.log(JSON.stringify({slot:point.slot,root:point.root,digest:store(dest,encode(record)),
      livePinnedHttps:true,independentOperationProved:false,initialTrustEstablished:false}));
  }catch{console.error('INCOMPLETE. Check independent header source, origin selection and time.');process.exitCode=2}
}
