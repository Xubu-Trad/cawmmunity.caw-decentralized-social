import {discoverFollowing,readFeedHead} from './discover-following.mjs';
import {operatorCheckpoint} from './operator-checkpoint.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {keccak256} from 'ethers';
import {readJsonBody,createLocalRpc} from '../local-rpc.mjs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {captureLocatedPost} from './locate-archived-post.mjs';
import {recheckFeed} from './recheck-feed.mjs';

const addr='127.0.0.1:34742';
const assets=new Map([
  ['/checkpoint/illustrations.mjs',['illustrations.mjs','text/javascript']],
  ['/checkpoint/plates.mjs',['plates.mjs','text/javascript']],
  ['/checkpoint/accent.mjs',['accent.mjs','text/javascript']],
  ['/checkpoint/panorama.css',['panorama.css','text/css']],
  ['/checkpoint/scene-checkpoint.png',['web-art/scene-checkpoint.webp','image/webp']],
  ['/checkpoint/scene-watch.png',['web-art/scene-watch.webp','image/webp']],
  ['/checkpoint/night.css',['night.css','text/css']],
  ['/checkpoint/community.css',['portal.css','text/css']], ['/checkpoint/feed.css',['following-watch.css','text/css']],
  ['/caw-symbol.png',['../../../public/caw-symbol.png','image/png']],
  ['/checkpoint/portal-messages.mjs',['portal-messages.mjs','text/javascript']],
  ['/checkpoint/following',['following-watch.html','text/html']], ['/checkpoint/following.mjs',['following-watch.mjs','text/javascript']],
  ['/checkpoint',['checkpoint.html','text/html']], ['/checkpoint/ui.mjs',['checkpoint-ui.mjs','text/javascript']],
  ['/checkpoint/style.css',['../../../public/styles.css','text/css']], ['/checkpoint/portal.css',['../../../public/website.css','text/css']]
]);
for(const name of ['vale9.webp','vale10.webp'])assets.set('/checkpoint/'+name,['web-art/'+name,'image/webp']);
for(const theme of ['xubu','eileen','cipher','gilgamesh','enkidu','shiba']){
  const name='theme-'+theme+'1.png';
  assets.set('/checkpoint/'+name,['web-art/theme-'+theme+'1.webp','image/webp']);
}
const load=file=>readFile(new URL(file,import.meta.url),'utf8');
export async function selectCheckpoint(rpc,pin=null){
  const {CAW_CHECKPOINT_FILE:file, CAW_CHECKPOINT_SIGNERS:allowedSigners,
    CAW_CHECKPOINT_SIGNER:signer, CAW_CHECKPOINT_HEIGHT:height}=process.env;
  const settings=[file,allowedSigners,signer,height];
  const signed=settings.some(value=>value!==undefined);
  if(signed){
    if(!settings.every(Boolean))throw Error('Signed checkpoint configuration is incomplete.');
    const checked=await operatorCheckpoint(rpc,height,{file,allowedSigners,signer});
    if(pin && (pin.height!==checked.height || pin.hash!==checked.hash))
      throw Error('Node disagrees with the supplied checkpoint.');
    pin={height:checked.height,hash:checked.hash};
  }
  return {pin,signed};
}
export async function serveCheckpointPortal(req,res,rpc,expectedHost=addr){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'");
  if(req.headers.host!==expectedHost){res.writeHead(403).end();return;}
  try{
    const path=req.url.split('?')[0];
    if(req.method==='GET' && assets.has(path)){
      const [file,type]=assets.get(path);res.setHeader('Content-Type',type);res.end(await readFile(new URL(file,import.meta.url)));return;
    }
    res.setHeader('Content-Type','application/json');
    const watch=/^\/checkpoint\/following\/([a-z0-9]+)$/.exec(path);
    if(req.method==='GET' && (watch || path==='/checkpoint/head')){
      if(!rpc)throw Error('Connect the portal to a disposable node to watch a username.');
      const query=new URLSearchParams(req.url.split('?').slice(1).join('?'));
      let pin=query.has('height') || query.has('hash')?{height:query.get('height'),hash:query.get('hash')}:null;
      const selected=await selectCheckpoint(rpc,pin);
      pin=selected.pin;
      const signed=selected.signed;
      if(!watch){
        const block=await readFeedHead(rpc,pin);
        res.end(JSON.stringify({head:block.hash,height:block.number,signed}));return;
      }
      const result=await discoverFollowing(rpc,watch[1],pin);
      res.end(JSON.stringify({...result,signed}));return;
    }
    if(req.method==='GET' && path==='/checkpoint/config'){res.end(JSON.stringify({live:!!rpc}));return;}
    if(req.method==='GET' && path==='/checkpoint/example'){
      const files=await Promise.all(['branch-check/archive','peer-check/located'].map(name=>load('samples/'+name+'.json')));
      res.end(JSON.stringify({checkpoint:'0x3ae8c74183bc3aae8e9e2dd27aad137ac6960f33d745a4ecd3c7ef61c68d06ae',files}));return;
    }
    if(req.method!=='POST'||path!=='/checkpoint/verify'){res.writeHead(404).end();return;}
    if(req.headers.origin!=='http://'+expectedHost || req.headers['content-type']!=='application/json'){res.writeHead(403).end();return;}
    const {files,checkpoint,height,live}=await readJsonBody(req,1048576,'Selection exceeds 1 MiB.');
    if(!Array.isArray(files)||files.length<2||files.length>64||!/^0x[0-9a-f]{64}$/.test(checkpoint))throw Error('Select archives, packets and a lowercase checkpoint hash.');
    const archives=new Map(), packets=[];
    for(const raw of files){
      const item=parseBoundedJson(raw,1048576);
      if(Object.hasOwn(item,'header')){
        const hash=keccak256(item.header);
        if(archives.has(hash))throw Error('Duplicate block archive.');
        archives.set(hash,item);
      }else packets.push(item);
    }
    if(!packets.length||packets.length>32)throw Error('Select 1–32 post packets.');
    const entries=[],used=new Set();
    for(const packet of packets){
      const {originalBlockHash:block,transactionHash:tx}=packet;
      const archive=archives.get(block);
      if(!archive)throw Error('Missing original archive for '+block);
      if(live && !rpc)throw Error('A local node is required for fresh evidence.');
      const evidence=live?await captureLocatedPost(rpc,archive,block,tx,height):packet;
      if(evidence.checkpointHash!==checkpoint)throw Error('Checkpoint mismatch. Review the selected hash.');
      entries.push({block,tx,archive,packet:evidence});used.add(block);
    }
    if(used.size!==archives.size)throw Error('An archive has no matching packet.');
    const result=recheckFeed(checkpoint,entries,{includeArchivedCredits:true});
    if(live){
      const finalBlock=await rpc('eth_getBlockByNumber',[height,false]);
      if(finalBlock?.hash!==checkpoint || finalBlock.number!==height)
        throw Error('Checkpoint hash or height changed. Recheck the feed.');
    }
    res.end(JSON.stringify(result));
  }catch(error){res.writeHead(400,{'Content-Type':'text/plain'}).end(error.message);}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const rpc=process.argv[2]?createLocalRpc(process.argv[2]):null;
  http.createServer((req,res)=>serveCheckpointPortal(req,res,rpc)).listen(34742,'127.0.0.1',()=>console.log('Open http://'+addr+'/checkpoint'));
}
