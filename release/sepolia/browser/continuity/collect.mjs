// Independent collector. Read only from a local Anvil archive, no sponsor,
// previous index, wallet or journal. Do not send the lookup digest over RPC.
import {readFileSync,writeFileSync} from 'node:fs';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {collect} from './evidence.mjs';
const [port,path,output]=process.argv.slice(2);
if(process.argv.length!==5 || !/^[1-9][0-9]{0,4}$/.test(port) || Number(port)>65535)
  throw Error('Usage: node collect.mjs LOCAL_ANVIL_PORT DEPLOYMENT_RECORD NEW_FILE < lookup.json');
const allowed=new Set(['eth_chainId','eth_getBlockByHash','eth_getBlockByNumber',
  'eth_getRawTransactionByHash','eth_getTransactionReceipt','eth_getProof','eth_getCode','eth_call']);
async function rpc(method,params){
  if(!allowed.has(method))throw Error('Unsupported read');
  const response=await fetch('http://127.0.0.1:'+port,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  if(!response.ok)throw Error('Unavailable archive');
  let size=0;
  const parts=[];
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>1048576)throw Error('Response too large');
    parts.push(chunk);
  }
  const reply=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(parts)));
  if(reply.id!==1 || reply.jsonrpc!=='2.0' || reply.error || reply.result==null)throw Error('Incomplete read');
  return reply.result;
}
try{
  const record=parseBoundedJson(readFileSync(path,'utf8'),32768);
  const {digest,anchor}=parseBoundedJson(readFileSync(0,'utf8'),512);
  const {text}=await collect({record,rpc,digest,anchor});
  writeFileSync(output,text,{flag:'wx',mode:0o600});
  console.log('Local evidence saved. Verify offline against your original digest and trusted block hash.');
}catch{
  console.error('INCOMPLETE. Check the record, lookup, output path and archive coverage. Do not resend.');
  process.exitCode=1;
}
