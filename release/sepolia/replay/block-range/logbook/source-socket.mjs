// Source-only Linux tool. Complete the entire read first. Only then can a
// local private Unix socket answer from RAM. No node, URL or protocol can
// be chosen by a visitor. This script never creates a network listener.
import {createServer} from 'node:http';
import {dirname,join} from 'node:path';
import {lstatSync,readdirSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {read} from '../../../observer/transport.mjs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {pin,settings,privateDir} from './range-reader.mjs';
import {reader} from './acquire.mjs';
import {prepareWindow} from './source-window.mjs';

const budget=15*60*1000;
const guardedHeaders=['host','content-length','content-type','origin','cookie','authorization',
  'transfer-encoding','expect','upgrade','proxy-authorization','content-encoding','referer'];

function envelope(req){
  need(req.method==='POST'&&req.url==='/'&&req.httpVersion==='1.1','request line');
  const h=req.headersDistinct;
  for(const k of guardedHeaders.slice(0,3))need(h[k]?.length===1,'single header');
  for(const k of guardedHeaders.slice(3))need(!h[k],'unsupported header');
  const m=/^127\.0\.0\.1:([1-9]\d{3,4})$/.exec(h.host[0]);
  need(m&&Number(m[1])>=1024&&Number(m[1])<=65535&&h['content-type'][0]==='application/json','local request');
  const n=h['content-length'][0];
  need(/^[1-9]\d{0,3}$/.test(n)&&Number(n)<=4096,'body size');
  return Number(n);
}

// This layer never sees the original provider or any file names.
export function requests(view,now=()=>performance.now()){
  const start=now();
  let count=3*view.summary.requests+32,bytes=128<<20;
  const current=()=>{const at=now();return at>=start&&at<start+budget};
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Connection','close');
    try{
      need(current()&&--count>=0&&bytes>0,'budget');
      const n=envelope(req),chunks=[];
      let size=0;
      for await(const part of req){
        need((size+=part.length)<=n,'overlong');
        chunks.push(part);
      }
      need(req.complete&&n===size&&!Object.keys(req.trailers).length&&current(),'incomplete');
      const answer=view.lookup(Buffer.concat(chunks,size));
      need((bytes-=answer.length)>=0&&current(),'reply budget');
      res.writeHead(200,{'Content-Type':'application/json','Content-Length':answer.length});
      res.end(answer);
    }catch{
      if(!res.headersSent&&!res.destroyed){res.writeHead(400);res.end('unavailable\n')}
      else res.destroy();
    }
  };
}

export function localServer(view){
  const server=createServer({maxHeaderSize:4096,headersTimeout:4000,requestTimeout:7000,
    connectionsCheckingInterval:1000,requireHostHeader:true},requests(view));
  server.maxConnections=3;
  server.maxRequestsPerSocket=1;
  server.maxHeadersCount=0; // parse every header within the hard byte cap
  server.setTimeout(7000,s=>s.destroy());
  for(const k of ['connect','upgrade'])server.on(k,(_,socket)=>socket.destroy());
  for(const k of ['checkContinue','checkExpectation'])server.on(k,(_,response)=>response.destroy());
  server.on('clientError',(_,socket)=>socket.destroy());
  return server;
}

export function sourceReader(port){
  need(typeof port==='string'&&/^[1-9]\d{3,4}$/.test(port)&&+port>=1024&&+port<=65535&&
    !process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'local read port');
  const url='http://127.0.0.1:'+port;
  const base=reader(url);
  return async(method,params)=>{
    if(method!=='eth_getProof'||params[1]?.length===0)return base(method,params);
    const [address,keys,at]=params;
    need(params.length===3&&/^0x[0-9a-f]{40}$/.test(address)&&Array.isArray(keys)&&
      keys.length>0&&keys.length<=16&&keys.every(k=>/^0x[0-9a-f]{64}$/.test(k))&&
      at.requireCanonical===true&&/^0x[0-9a-f]{64}$/.test(at.blockHash),'proof');
    const result=await read(url,{jsonrpc:'2.0',id:1,method,
      params:[address,keys,{blockHash:at.blockHash,requireCanonical:true}]});
    need(result?.jsonrpc==='2.0'&&result.id===1&&Object.keys(result).length===3&&result.result,'RPC');
    return result.result;
  };
}

function empty(dir){
  privateDir(dir);
  need(readdirSync(dir).length===0,'empty private directory');
}
async function run(args,phase){
  const paired=args[0]==='trial-check'||args[0]==='trial-serve';
  const saved=paired||args[0]==='saved-check'||args[0]==='saved-serve';
  const mode=saved?args[0].slice(6):args[0];
  const [parent,roles,a,prior,b,tip,dir]=args.slice(saved?3:2);
  need(process.platform==='linux'&&process.getuid()>0&&process.getuid()===process.geteuid()&&
    (mode==='check'&&args.length===(saved?9:8)||mode==='serve'&&args.length===(saved?10:9)),'Linux and unprivileged owner required');
  need(/^[1-9]\d{0,3}$/.test(a)&&new Set([parent,roles,prior,tip]).size===4,'source stops');
  for(const f of [parent,roles,prior,tip])privateDir(dirname(f));
  if(dir!==undefined)empty(dir);
  const opts=settings(b,parent,roles);
  const config={parent:opts.origin.slice(2),roles:opts.roles,paired,
    first:Number(a),earlier:'0x'+pin(prior),end:opts.end,tip:'0x'+pin(tip)};
  // With saved responses there is no port or provider and no online fallback.
  const view=saved?await (await import('./stored-source.mjs')).storedFiles(config,args[1],args[2],phase):
    await prepareWindow(config,sourceReader(args[1]),phase);
  if(mode==='check'){privateResult(view.summary);return}
  // AF_UNIX only, private parent and fresh pathname. Never remove a stale
  // socket or replace a previous station. There is no numeric listen mode.
  phase('PRIVATE_SOCKET');
  process.umask(0o077);
  const path=join(dir,'reads.sock');
  need(Buffer.byteLength(path)<=100,'short socket path');
  empty(dir);
  const server=localServer(view);
  let timer;
  const close=()=>{clearTimeout(timer);server.close();server.closeAllConnections()};
  try{
    server.listen({path,backlog:3});
    await once(server,'listening');
    const s=lstatSync(path);
    need(server.address()===path&&s.isSocket()&&s.uid===process.getuid()&&!(s.mode&0o077),'private socket');
    server.on('error',()=>{process.exitCode=2;close()});
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,close);
    timer=setTimeout(close,budget);
    privateResult({...view.summary,localSocket:true,maxSeconds:900});
    await once(server,'close');
  }finally{if(server.listening)close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  let phase='LOCAL_INPUTS';
  run(process.argv.slice(2),stage=>{phase=stage}).catch(()=>{
    console.error('INCOMPLETE. First stopping stage: '+phase+'. No recovery claim.');
    process.exitCode=2;
  });
}
