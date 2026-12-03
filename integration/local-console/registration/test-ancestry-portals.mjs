import assert from 'node:assert/strict';
import {fork,spawn} from 'node:child_process';
import {once} from 'node:events';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {serveCheckpointPortal} from './checkpoint-portal.mjs';
import {createLocalRpc} from '../local-rpc.mjs';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const children=[];
async function fixture(timestamp){
  const child=fork(cwd+'test-caw-runtime.mjs',['--recaw-rollback'],{cwd,
    env:{...process.env,CAW_ANCESTRY_TIMESTAMP:String(timestamp)}});
  const exit=once(child,'exit');
  children.push({child,exit});
  const ready=await Promise.race([once(child,'message'),exit.then(([code])=>{throw Error('fixture exited: '+code)})]);
  return ready[0];
}
let portal;
try {
  const first=await fixture(2000000000),selected=await fixture(2000000200);
  assert.notEqual(first.endpoint,selected.endpoint);
  assert.equal(first.original,selected.original);
  assert.equal(first.originalHeight,selected.originalHeight);
  assert.notEqual(first.originalBlock,selected.originalBlock);
  const peer=createLocalRpc(first.endpoint),local=createLocalRpc(selected.endpoint);
  let mixed=false, failedReceipt=false, substitutions=0;
  function portalRpc(){
    let selectedEventRead=false;
    return async(method,params)=>{
    if(mixed && selectedEventRead && method==='eth_getTransactionReceipt' && params[0]===selected.original){
      const receipt=await peer(method,params);
      assert.equal(receipt.blockHash,first.originalBlock);
      substitutions++;
      return receipt;
    }
    const result=await local(method,params);
    if(failedReceipt && method==='eth_getTransactionReceipt' && params[0]===selected.hash){
      assert.equal(result.status,'0x1');
      assert.ok(result.logs.length);
      return {...result,status:'0x0'};
    }
    if(method==='eth_getLogs')selectedEventRead=result.some(log=>log.transactionHash===selected.hash);
    return result;
    };
  };
  portal=http.createServer((req,res)=>serveCheckpointPortal(req,res,portalRpc(),'127.0.0.1:'+portal.address().port));
  portal.listen(0,'127.0.0.1');await once(portal,'listening');
  const url='http://127.0.0.1:'+portal.address().port+'/checkpoint/following';
  const browser=spawn('python3',['test-ancestry-portals.py'],{cwd,stdio:['pipe','pipe','inherit']});
  const exited=once(browser,'exit');
  const {createInterface}=await import('node:readline');
  const lines=createInterface({input:browser.stdout});
  browser.stdin.write(JSON.stringify({first,selected,url})+'\n');
  try {
    for await(const line of lines){
      if(line==='MIX' || line==='RESTORE' || line==='FAILED_RECEIPT'){
        mixed=line==='MIX';
        failedReceipt=line==='FAILED_RECEIPT';
        // Advance the selected tip so a remembered feed refreshes automatically.
        await local('evm_mine',[]);
        browser.stdin.write('ready\n');
      } else console.log(line);
    }
    assert.equal((await exited)[0],0);
    assert.ok(substitutions>=1);
    console.log('Verified foreign receipt substitutions:',substitutions);
  }finally{browser.stdin.end();if(browser.exitCode===null)browser.kill();}
}finally{
  portal?.close();
  for(const {child} of children)if(child.connected)child.send('finish');
  await Promise.all(children.map(({exit})=>exit));
}
