import {readFileSync} from 'node:fs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {verifyFinality} from './finality.mjs';

const fixtureRoot='0x9f43aa96c6e04cfb51cf5292de6d0ffd82d3b0bb7728504713cbc55bbabd6210';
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

async function main(args) {
  if(args.length===1 && args[0]==='--sample'){
    const data=parseBoundedJson(readFileSync(new URL('./finality.json',import.meta.url),'utf8'));
    return {mode:'historical fixture',...verifyFinality(fixtureRoot,data,1797194800)};
  }
  const [mode,root]=args;
  if(args.length!==2 || mode!=='--live' || !/^0x[0-9a-f]{64}$/.test(root))
    throw Error('Use --sample or --live <independently trusted recent Sepolia beacon block root>');
  const base='https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/';
  const [bootstrap,update]=await Promise.all([read(base+'bootstrap/'+root),read(base+'finality_update')]);
  const hash=update.data.finalized_header.execution_block_hash;
  if(typeof hash!=='string'||!/^0x[0-9a-f]{64}$/.test(hash)) throw Error('Missing execution hash');
  const reply=await read('https://ethereum-sepolia-rpc.publicnode.com',{
    method:'eth_getBlockByHash',jsonrpc:'2.0',id:1,params:[hash,false]});
  if(reply.id!==1 || reply.jsonrpc!=='2.0' || 'error' in reply || !reply.result) throw Error('Invalid RPC response');
  const now=Math.floor(Date.now()/1000);
  return {mode:'live',checkedAt:now,...verifyFinality(root,{bootstrap,update,execution:reply.result},now)};
}
try { console.log(JSON.stringify(await main(process.argv.slice(2)),null,2)); }
catch(error) { console.error('No verified result.',error.message); process.exitCode=1; }
