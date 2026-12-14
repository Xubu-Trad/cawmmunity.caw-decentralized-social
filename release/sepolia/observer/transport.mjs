import {parseBoundedJson} from '../../../public/bounded-json.mjs';
export async function read(url,body) {
  const signal=AbortSignal.timeout(18000);
  let response;
  try {
    response=await fetch(url,{redirect:'error',signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{accept:'application/json',...(body?{'content-type':'application/json'}:{})},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  } catch {
    throw Error(signal.aborted?'Provider request timed out.':'Connection unavailable or blocked by the browser.');
  }
  if(!response.ok) {
    response.body?.cancel().catch(()=>{});
    throw Error('Provider returned '+response.status);
  }
  const reader=response.body?.getReader();
  if(!reader) throw Error('Provider returned an empty response.');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let text='';
  let size=0;
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      if((size+=value.length)>1048576) throw Error('Oversize response');
      text+=decoder.decode(value,{stream:true});
    }
    return parseBoundedJson(text+decoder.decode());
  } catch {
    throw Error(signal.aborted?'Provider request timed out.':'Invalid, incomplete or oversized JSON.');
  } finally { reader.cancel().catch(()=>{}); }
}

export async function rpc(method,params,provider='panda') {
  const url=provider==='panda' ? 'https://rpc.sepolia.ethpandaops.io' :
    provider==='publicnode' ? 'https://ethereum-sepolia-rpc.publicnode.com' : null;
  if(!url) throw Error('Unknown provider');
  try {
    const reply=await read(url,{method,jsonrpc:'2.0',id:1,params});
    if(reply?.id!==1 || reply.jsonrpc!=='2.0' || 'error' in reply || !reply.result || Object.keys(reply).length!==3)
      throw Error(Number.isSafeInteger(reply?.error?.code)?'RPC error '+reply.error.code+'.':'Invalid RPC envelope or missing result.');
    return reply.result;
  } catch(error) {
    const failure=Error(new URL(url).hostname+' · '+method+' · '+error.message);
    if(error.message==='Provider returned 429') failure.rateLimited=true;
    throw failure;
  }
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
