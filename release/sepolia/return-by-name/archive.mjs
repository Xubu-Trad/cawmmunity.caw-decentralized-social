import {need} from '../pilot/roots.mjs';
import {readByName,recentWindow} from './return.mjs';
export const methods=new Set(['eth_chainId','eth_getBlockByNumber','eth_getBlockByHash',
  'eth_getRawTransactionByHash','eth_getTransactionReceipt','eth_getProof','eth_getCode','eth_call']);
const bound=2048,cap=16*1024*1024;
function key(method,params){
  need(methods.has(method)&&Array.isArray(params)&&!params.includes('latest')&&!params.includes('pending'),
    'Only explicit historical reads are supported');
  return JSON.stringify([method,params]);
}

export async function recordReads(rpc,input){
  const map=new Map();
  async function read(method,params){
    const k=key(method,params);
    if(!map.has(k)){
      need(map.size<bound,'Read budget');
      map.set(k,Promise.resolve(rpc(method,params)));
    }
    return structuredClone(await map.get(k));
  }
  const report=await readByName({...input,rpc:read});
  const recent=await recentWindow({...input,rpc:read});
  need(recent.status==='INCOMPLETE'&&recent.resend===false,'No missed reference in control');
  const rows=await Promise.all([...map].map(async([k,v])=>[k,await v]));
  const bytes=JSON.stringify(rows);
  need(Buffer.byteLength(bytes)<=cap,'Local capture too large');
  return {report,bytes,recent};
}

export function offline(bytes){
  need(typeof bytes==='string'&&Buffer.byteLength(bytes)<=cap,'Archive size');
  const reads=JSON.parse(bytes);
  need(Array.isArray(reads)&&reads.length>0&&reads.length<=bound,'Archive row count');
  const records=new Map(),used=new Set();
  for(const pair of reads){
    need(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string','Archive pair');
    const [k,v]=pair;
    const params=JSON.parse(k);
    need(Array.isArray(params)&&params.length===2&&key(...params)===k&&!records.has(k)&&v!=null,
      'Unexpected or conflicting read');
    records.set(k,v);
  }
  return {
    async rpc(method,params){
      const k=key(method,params);
      need(records.has(k),'Unresolved historical read');
      used.add(k);
      return structuredClone(records.get(k));
    },
    complete(){
      need(used.size===records.size,'Unused data in local capture');
      return records.size;
    }
  };
}
