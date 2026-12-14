// Opt-in collection only. Never take an endpoint or the trust root from an archive.
// The caller must authenticate the starting checkpoint separately.
// node acquire.mjs --online receipts|replay HTTPS_ORIGIN STARTING_ROOT FINALITY_JSON NEW_DIRECTORY
// Use one lowercase HTTPS origin without slash or credentials. Replay additionally
// requires debug_executionWitness. Both modes still require offline verification.
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,mkdirSync,openSync,readSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';

const MiB=1048576;
const sha=data=>createHash('sha256').update(data).digest('hex');
const utf8=bytes=>new TextDecoder('utf8',{fatal:true}).decode(bytes);
const check=value=>{if(!value)throw Error('Incomplete acquisition');};
const q=n=>'0x'+n.toString(16);
const hash=value=>typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value);

export function source(input){
  check(typeof input==='string' && input.length<256);
  const u=new URL(input);
  check(u.protocol==='https:' && !u.port && input===u.origin &&
    /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(u.hostname) &&
    !/\.(?:local|localhost|internal)$/.test(u.hostname));
  return u.origin;
}

export function snapshot(path,limit=MiB){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
  try{
    const stat=fstatSync(fd);
    check(Number.isSafeInteger(limit) && stat.isFile() && stat.size>0 && stat.size<=limit);
    const data=Buffer.alloc(stat.size);
    for(let n=0;n<data.length;){
      const count=readSync(fd,data,n,data.length-n);
      check(count>0);
      n+=count;
    }
    check(readSync(fd,Buffer.alloc(1))===0);
    return data;
  }finally{closeSync(fd);}
}

async function request(url,id,method,params,max){
  const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'content-type':'application/json',accept:'application/json'},
    body:JSON.stringify({id,jsonrpc:'2.0',method,params})});
  if(!res.ok || res.redirected || !res.body){
    await res.body?.cancel().catch(()=>{});
    throw Error('Unavailable source');
  }
  const chunks=[];
  let bytes=0;
  for await(const chunk of res.body){
    bytes+=chunk.length;
    check(bytes<=max);
    chunks.push(chunk);
  }
  // The optional witness can exceed the bounded parser's 1 MiB ceiling.
  // Persist only the re-encoded object and require a separate complete replay.
  const text=utf8(Buffer.concat(chunks));
  const reply=max<=MiB?parseBoundedJson(text):JSON.parse(text);
  check(reply?.id===id && reply.jsonrpc==='2.0' && Object.hasOwn(reply,'result') &&
    reply.result!=null && Object.keys(reply).length===3);
  return reply.result;
}

export async function acquire([flag,kind,origin,root,input,destination,...extra]){
  check(flag==='--online' && ['receipts','replay'].includes(kind) &&
    hash(root) && input && destination && !extra.length);
  const url=source(origin);
  const files={'finality.json':snapshot(input)};
  const proof=parseBoundedJson(utf8(files['finality.json']));
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
  const tip=verifyFinality(root,proof,proof.at);
  let id=0;
  const rpc=(method,params,max=MiB)=>request(url,++id,method,params,max);
  check(await rpc('eth_chainId',[])==='0xaa36a7');
  const block=await rpc('eth_getBlockByHash',[tip.executionHash,true]);
  const header=verifySepoliaHeader(block,{now:proof.at,number:tip.executionBlock,hash:tip.executionHash,maxAgeSeconds:7200});
  check(header.stateRoot===tip.stateRoot && Array.isArray(block.transactions) &&
    block.transactions.length>0 && block.transactions.length<=4096);
  const receipts=await rpc('eth_getBlockReceipts',[tip.executionHash]);
  check(Array.isArray(receipts) && receipts.length===block.transactions.length);
  for(const [i,tx] of block.transactions.entries()){
    const rc=receipts[i];
    check(hash(tx.hash) && rc.transactionHash===tx.hash &&
      [tx,rc].every(x=>x.blockHash===tip.executionHash && x.blockNumber===q(tip.executionBlock) &&
        x.transactionIndex===q(i)));
  }
  files['block.json']=Buffer.from(JSON.stringify(block));
  files['receipts.json']=Buffer.from(JSON.stringify(receipts));
  if(kind==='replay'){
    const witness=await rpc('debug_executionWitness',[q(tip.executionBlock)],64*MiB);
    check(['headers','codes','state'].every(k=>Array.isArray(witness[k])) && witness.headers.length>0);
    files['witness.json']=Buffer.from(JSON.stringify(witness));
    check(files['witness.json'].length<=64*MiB);
  }
  const record={
    schema:'caw-historical-source/1',origin:url,profile:kind,chainId:11155111,
    observedAt:Math.floor(Date.now()/1000),block:tip.executionBlock,hash:tip.executionHash,
    transactions:block.transactions.length,receipts:receipts.length,startingRoot:root,
    requests:id,witnessIncluded:kind==='replay',initialTrustEstablished:false,
    operatorIndependenceEstablished:false,executionReplayed:false,receiptRootVerified:false,
    status:'ACQUISITION_ONLY',sha256:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,sha(v)]))
  };
  mkdirSync(destination,{mode:0o700});
  for(const [name,bytes] of Object.entries(files))
    writeFileSync(join(destination,name),bytes,{mode:0o600,flag:'wx'});
  writeFileSync(join(destination,'acquisition.json'),JSON.stringify(record,null,2)+'\n',{mode:0o600,flag:'wx'});
  return record;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  acquire(process.argv.slice(2)).then(data=>console.log(JSON.stringify(data,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the checkpoint, origin, method support, evidence sizes and new output path.');
    process.exitCode=1;
  });
}
