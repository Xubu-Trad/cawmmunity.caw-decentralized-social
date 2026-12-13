import {parseBoundedJson} from '../../../public/bounded-json.mjs';
export async function read(url,body) {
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

export async function rpc(method,params) {
  const reply=await read('https://rpc.sepolia.ethpandaops.io',{
    method,jsonrpc:'2.0',id:1,params});
  if(reply.id!==1 || reply.jsonrpc!=='2.0' || 'error' in reply || !reply.result) throw Error('Invalid RPC response');
  return reply.result;
}

export const lightClient='https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/';
export async function fetchAnchor(root,slot,child) {
  const [beacon,chain,block,finalized]=await Promise.all([
    read('https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/'+slot),
    rpc('eth_chainId',[]),rpc('eth_getBlockByNumber',['0x'+child.toString(16),false]),
    rpc('eth_getBlockByNumber',['finalized',false])
  ]);
  return {beacon,chain,block,finalized};
}
