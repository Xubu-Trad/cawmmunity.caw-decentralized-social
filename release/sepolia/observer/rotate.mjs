import {readFileSync} from 'node:fs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {verifyRotation,verifyWitnesses} from './witnesses.mjs';

async function read(url,body) {
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{accept:'application/json',...(body?{'content-type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  if(!response.ok) throw Error('Provider returned '+response.status);
  const parts=[];
  let size=0;
  for await (const bytes of response.body) {
    if((size+=bytes.length)>1048576) throw Error('Oversize response');
    parts.push(bytes);
  }
  return parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
}

async function rpc(method,params) {
  const reply=await read('https://rpc.sepolia.ethpandaops.io',{
    method,jsonrpc:'2.0',id:1,params});
  if(reply.id!==1 || reply.jsonrpc!=='2.0' || 'error' in reply || !reply.result) throw Error('Invalid RPC response');
  return reply.result;
}

async function main(args) {
  const [mode,root,s,b]=args;
  if(args.length!==4 || mode!=='--live' || !/^0x[0-9a-f]{64}$/.test(root) ||
     ![s,b].every(x=>/^[1-9][0-9]{0,9}$/.test(x)))
    throw Error('Use --live <trusted beacon root> <beacon slot> <child execution block number>');
  const slot=Number(s), child=Number(b);
  // Consult both witnesses before requesting proof material from Lodestar.
  const [beacon,chain,block,finalized]=await Promise.all([
    read('https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/'+s),
    rpc('eth_chainId',[]),rpc('eth_getBlockByNumber',['0x'+child.toString(16),false]),
    rpc('eth_getBlockByNumber',['finalized',false])
  ]);
  const witnesses={beacon,block,chain,finalized};
  verifyWitnesses(root,slot,child,witnesses,Math.floor(Date.now()/1000));
  const base='https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/';
  const [bootstrap,update]=await Promise.all([read(base+'bootstrap/'+root),read(base+'finality_update')]);
  const first=Math.floor(slot/8192);
  const count=Math.floor(Number(update.data.signature_slot)/8192)-first;
  if(!Number.isInteger(count)||count<0||count>2) throw Error('Outside supported committee range');
  const transitions=count ? await read(base+'updates?start_period='+first+'&count='+count) : [];
  const hash=update.data.finalized_header.execution_block_hash;
  if(typeof hash!=='string'||!/^0x[0-9a-f]{64}$/.test(hash)) throw Error('Missing execution hash');
  const execution=await rpc('eth_getBlockByHash',[hash,false]);
  const now=Math.floor(Date.now()/1000);
  return {mode:'live',checkedAt:now,...verifyRotation(root,slot,child,{witnesses,bootstrap,update,transitions,execution},now)};
}
try { console.log(JSON.stringify(await main(process.argv.slice(2)),null,2)); }
catch(error) { console.error('No verified result.',error.message); process.exitCode=1; }
