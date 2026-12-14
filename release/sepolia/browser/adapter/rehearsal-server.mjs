// Playwright only. Three random loopback ports, two sponsor accounts and
// one disposable Anvil chain. No public RPC selection or signer inputs.
import {createServer} from 'node:http';
import {fork} from 'node:child_process';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {getAddress,hexlify} from 'ethers';
import {ml_dsa65} from '../../../../integration/local-console/registration/node_modules/@noble/post-quantum/ml-dsa.js';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {fixture} from './fixture.mjs';
import {handler} from './serve.mjs';

const reads=new Set(['eth_chainId','eth_blockNumber','eth_getBalance','eth_call',
  'eth_gasPrice','eth_estimateGas','eth_getCode','eth_getProof','eth_getLogs',
  'eth_getBlockByHash','eth_getBlockByNumber','eth_getTransactionCount',
  'eth_getTransactionReceipt','eth_getTransactionByHash','eth_getRawTransactionByHash']);
const servers=[];
const sponsors=[];
const home=mkdtempDisposableSync(join(tmpdir(),'caw-sponsors-'));
let chain,stopping=false;
const hostOf=server=>'127.0.0.1:'+server.address().port;
const originOf=server=>'http://'+hostOf(server);
function json(res,body){
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
  res.end(JSON.stringify(body));
}
function deny(res,status){
  if(res.headersSent)res.destroy();
  else res.writeHead(status,{'Cache-Control':'no-store'}).end();
}
async function listen(){
  let respond;
  const server=createServer((req,res)=>{
    if(stopping || !respond || !server.listening)return deny(res,503);
    if(req.headers.host!==hostOf(server))return deny(res,403);
    Promise.resolve().then(()=>respond(req,res)).catch(()=>deny(res,500));
  });
  servers.push(server);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {origin:originOf(server),host:()=>hostOf(server),server,
    setHandler(fn){respond=fn;}};
}
function stop(server){
  if(!server.listening)return;
  server.close();
  server.closeAllConnections();
}
async function startSponsor(origin,from,index,port=0){
  if(stopping)throw Error();
  const child=fork(new URL('./sponsor.mjs',import.meta.url),[],{
    execArgv:[],env:{PATH:process.env.PATH},stdio:['ignore','ignore','ignore','ipc']});
  const exited=new Promise(resolve=>child.once('close',resolve));
  const sponsor={port,async close(){
    if(child.exitCode===null && child.signalCode===null)child.kill('SIGTERM');
    const timeout=setTimeout(()=>child.kill('SIGKILL'),8000);
    try{await exited;}finally{clearTimeout(timeout);}
  }};
  sponsors[index]=sponsor;
  const ready=once(child,'message',{signal:AbortSignal.timeout(15000)});
  child.send({record:chain.record,endpoint:chain.endpoint,from,origin,port,
    file:join(home.path,index+'.sqlite')});
  const [message]=await Promise.race([ready,exited.then(()=>{throw Error('Sponsor stopped');})]);
  if(!Number.isInteger(message.port)||message.port<1 || (port && message.port!==port))throw Error();
  sponsor.port=message.port;
  sponsor.origin='http://127.0.0.1:'+message.port;
}
async function shutdown(){
  stopping=true;
  for(const server of servers)stop(server);
  await Promise.all(sponsors.map(s=>s.close()));
  await chain?.close();
  home.remove();
}
async function body(req){
  if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')throw Error();
  const chunks=[];
  let n=0;
  for await(const chunk of req){
    n+=chunk.length;
    if(n>65536)throw Error();
    chunks.push(chunk);
  }
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks)),65536);
}
async function request({method,params=[]}){
  const {user,rpc,record:{contracts}}=chain;
  if(!Array.isArray(params))throw Error();
  if(method==='eth_accounts'||method==='eth_requestAccounts')return [user];
  if(reads.has(method))return rpc(method,params);
  if(method!=='eth_sendTransaction'||params.length!==1)throw Error();
  const [tx]=params;
  if(getAddress(tx.from)!==user ||
    ![contracts.TestCaw.address,contracts.FundedWallet.address].includes(getAddress(tx.to)) ||
    (tx.chainId!==undefined && tx.chainId!=='0xaa36a7') ||
    BigInt(tx.value??0)!==0n || !/^0x[0-9a-f]+$/i.test(tx.data) ||
    Object.keys(tx).some(key=>!['from','to','chainId','value','data','gas','gasPrice'].includes(key)))throw Error();
  return rpc(method,params);
}
async function start(){
  if(process.argv.length!==3)throw Error();
  const keys=ml_dsa65.keygen(new Uint8Array(32).fill(17));
  keys.secretKey.fill(0);
  chain=await fixture(process.argv[2],hexlify(keys.publicKey));
  if(stopping)return shutdown();
  const {record,user,buyer,relayA,relayB}=chain;
  const app=await listen();
  await startSponsor(app.origin,relayA,0);
  await startSponsor(app.origin,relayB,1);
  let restarting=false;
  const serve=await handler({rehearsal:true,host:app.host,relays:sponsors.map(s=>s.origin)});
  if(stopping)return shutdown();
  app.setHandler(async(req,res)=>{
    if(req.headers.origin && req.headers.origin!==app.origin)return deny(res,403);
    if(req.url==='/fixture' && req.method==='GET')return json(res,{record,user,buyer,relayA,relayB});
    if(!['/rpc','/stop-a','/restart-b','/peer-post'].includes(req.url))return serve(req,res);
    if(req.method!=='POST' || req.headers.origin!==app.origin)return deny(res,403);
    if(req.url==='/peer-post'){
      try{return json(res,{post:await chain.peerPost()});}
      catch{return deny(res,409);}
    }
    if(req.url==='/stop-a'){
      await sponsors[0].close();
      return json(res,{result:true});
    }
    if(req.url==='/restart-b'){
      if(restarting)return deny(res,409);
      restarting=true;
      try{
        const prior=sponsors[1];
        await prior.close();
        await startSponsor(app.origin,relayB,1,prior.port);
      }finally{restarting=false;}
      return json(res,{result:true});
    }
    try{return json(res,{result:await request(await body(req))});}
    catch{return json(res,{error:'Local RPC request denied or failed.'});}
  });
  console.log(app.origin);
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,shutdown);
try{await start();}
catch{
  await shutdown();
  console.error('Unable to start the local wallet rehearsal. Check the compiler artifacts and test dependencies.');
  process.exitCode=1;
}
