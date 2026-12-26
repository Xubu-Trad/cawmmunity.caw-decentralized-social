// Two independent checks of an execution-derived beacon root. Bootstrap SSZ & finality
// below run from the new root. The older LC chain is reopened independently in bind.mjs.
import assert from 'node:assert/strict';
import {startCommittee} from '../../../observer/finality.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {clock,stamp,timely} from './collect.mjs';
import {rotate} from '../witness.mjs';

const store='0x0000f90827f1c53a10cb7a02335b175320002935';
const code='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
export async function verifyOrigin(point,{start,steps,tip,execution,proof,at},now=clock(),archive=false) {
  assert(Number.isSafeInteger(at)&&Number.isSafeInteger(now)&&point.at<=at&&at<=now,'observation order');
  timely(point.slot,at,archive?at:now);
  assert.equal(startCommittee(point.root,start).base,point.slot,'checkpoint disagrees with beacon header');
  const {active,rotations}=rotate(point,start,steps,at);
  const signed=active.verify(tip,execution,at);
  const count=Math.floor(signed.signatureSlot/8192)-Math.floor(point.slot/8192);
  assert.equal(count,rotations.length,'missing committee transition');
  assert(signed.finalizedSlot>=point.finalized&&signed.executionBlock>=point.height&&
    signed.executionTime===stamp(signed.finalizedSlot-1),'behind selected execution root');
  if(signed.executionBlock===point.height){
    assert(proof===null&&signed.executionHash===point.hash&&signed.stateRoot===point.stateRoot&&
      signed.finalizedSlot===point.finalized,'same-height conflict');
  }else{
    assert(signed.executionBlock-point.height<=8191&&signed.finalizedSlot>point.finalized&&proof,'need ancestor proof');
    const key=word(point.height%8191);
    const get=await proveSlots(signed,async()=>proof,store,code,[key]);
    assert.equal(word(get(key)),point.hash,'conflicting finalized ancestor');
  }
  return {signedSlot:signed.finalizedSlot,signedRoot:signed.finalizedBeaconRoot,
    signatureSlot:signed.signatureSlot,participants:signed.participants,rotations:count,
    head:signed.executionHash,height:signed.executionBlock,originProvedUnderLaterHead:proof!==null};
}
import {read,lightClient} from '../../../observer/transport.mjs';
import {open,encode,store as persist,recover} from './collect.mjs';
import {pathToFileURL} from 'node:url';

export async function obtain(point,start,steps,tip,execution,reader) {
  let proof=null;
  if(Number(execution.number)>point.height){
    const key=word(point.height%8191);
    proof=await reader('eth_getProof',[store,[key],{blockHash:execution.hash,requireCanonical:true}]);
  }
  const bytes={start,steps,tip,execution,proof,at:clock()};
  const result=await verifyOrigin(point,bytes);
  return {bytes,result};
}

export async function bootstrap(point) {
  const start=await read(lightClient+'bootstrap/'+point.root);
  assert.equal(startCommittee(point.root,start).base,point.slot,'bootstrap');
  return start;
}
export async function reader(method,params) {
  const data=await read('https://sepolia.gateway.tenderly.co',{method,params,jsonrpc:'2.0',id:1});
  assert(data.jsonrpc==='2.0'&&data.id===1&&data.result&&!data.error,'execution response');
  return data.result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,file,pin,path,decision,dest,...extra]=process.argv.slice(2);
    assert(mode==='--online'&&dest&&!extra.length);
    const point=await recover(open(path,decision),open(file,pin,4096),clock());
    const start=await bootstrap(point);
    const tip=await read(lightClient+'finality_update');
    const {transactions,uncles,size,totalDifficulty,withdrawals,...execution}=
      await reader('eth_getBlockByHash',[tip.data.finalized_header.execution_block_hash,false]);
    const count=Math.floor(Number(tip.data.signature_slot)/8192)-Math.floor(point.slot/8192);
    assert(count===0||count===1,'unsupported committee interval');
    const steps=[];
    if(count){
      const period=Math.floor(point.slot/8192);
      const list=await read(lightClient+'updates?start_period='+period+'&count=1');
      assert(Array.isArray(list)&&list.length===1);
      const update=list[0];
      let bridge=null;
      const slot=Number(update.data.finalized_header.beacon.slot);
      if(slot<point.slot){
        const root=(await read('https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/'+slot)).data.root;
        assert(/^0x[0-9a-f]{64}$/.test(root));
        bridge={root,bootstrap:await read(lightClient+'bootstrap/'+root)};
      }
      steps.push({update,bridge});
    }
    const {bytes,result}=await obtain(point,start,steps,tip,execution,reader);
    console.log(JSON.stringify({origin:decision,...result,digest:persist(dest,encode(bytes)),
      initialTrustEstablished:false,independentCustody:false},null,2));
  }catch(e){
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,99));
    process.exitCode=2;
  }
}
