// A source operator can examine already held ordinary responses. This is
// not a holder restore, a public RPC, an independent reference or a witness.
// Only a verified finite view escapes. Never send archive files to a peer.
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {one,openParts,privateDir,digest,limits} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {prepareWindow} from './source-window.mjs';

const decode=raw=>new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(raw);
const marked='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
const at=n=>'0x'+n.toString(16);
const key=k=>{
  need(typeof k==='string'&&/^0x[0-9a-f]{1,64}$/.test(k),'storage key');
  return '0x'+k.slice(2).padStart(64,'0');
};

function rows(raw,max){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8<<20,'file bounds');
  const parts=decode(raw).split(/\r?\n/,max+2);
  if(parts.at(-1)==='')parts.pop();
  need(parts.length&&parts.length<=max&&parts.every(p=>p.length),'empty or excessive rows');
  return parts;
}

// A proof may have been saved by a client that grouped or ordered keys
// differently. Reuse individual paths only within a single account, block
// and identical account proof. The pinned reader later proves every value.
function slots(raw){
  const parts=rows(raw,96);
  const byAddress=new Map();
  for(const s of parts){
    const row=parseBoundedJson(s,192<<10);
    const envelope=Object.hasOwn(row,'result')||Object.hasOwn(row,'jsonrpc');
    if(envelope)need(row.jsonrpc==='2.0'&&Object.hasOwn(row,'result')&&
      Object.keys(row).every(k=>['jsonrpc','result','id'].includes(k)),'storage reply');
    const p=envelope?row.result:row;
    const {address,accountProof,codeHash,storageHash,balance,nonce,storageProof}=p;
    need(typeof address==='string'&&/^0x[0-9a-f]{40}$/.test(address)&&Array.isArray(storageProof)&&
      storageProof.length>0&&storageProof.length<=96,'account and storage paths');
    const account={address,accountProof,codeHash,storageHash,balance,nonce};
    const fingerprint=digest(account);
    if(!byAddress.has(address))byAddress.set(address,{account,fingerprint,paths:new Map()});
    const group=byAddress.get(address);
    need(group.fingerprint===fingerprint,'mixed account proofs');
    for(const path of storageProof){
      const k=key(path.key);
      need(!group.paths.has(k),'duplicate storage proof');
      group.paths.set(k,path);
    }
  }
  return byAddress;
}

export async function storedWindow(opts,ordinary,supplement,phase=()=>{}){
  phase('SAVED_RECORDS');
  const {parent,roles,end}=opts;
  limits(String(end),parent,roles);
  need(Array.isArray(ordinary)&&ordinary.length===5&&Buffer.isBuffer(ordinary[0])&&ordinary[0].length<=64&&
    parseBoundedJson(decode(ordinary[0]),64)==='0xaa36a7','saved chain');
  const [,headers,receipts,programs,last]=ordinary;
  need(rows(headers,end).length===end&&rows(programs,4).length===4,'source coverage');
  const groups=rows(receipts,end).length;
  const {blocks}=unpack([headers],end),{batches}=unpack([receipts],end),{proofs}=unpack([programs],end);
  need(blocks.size===end&&groups===batches.size&&proofs.length===4,'missing or repeated source rows');
  for(const values of blocks.values())need(values[0].extraData!==marked,'derived rehearsal');
  const accounts=new Map(proofs.map(p=>[p.address,p]));
  need(accounts.size===4,'terminal accounts');
  const seen=new Set();
  phase('SAVED_PROOFS');
  need(supplement instanceof Map&&supplement.size>=1&&supplement.size<=7,'transfer evidence');
  const tables=new Map();
  let size=0;
  for(const [height,raw] of supplement){
    need(Number.isSafeInteger(height)&&height>=5&&height<end&&Buffer.isBuffer(raw)&&
      (size+=raw.length)<=32<<20,'supplement bounds');
    tables.set(blocks.get(height)[0].hash,slots(raw));
  }
  tables.set(blocks.get(end)[0].hash,slots(last));
  need(tables.size===supplement.size+1,'duplicate block');
  const lookup=async(method,params)=>{
    const [n,keys,point]=params;
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber'&&keys===false)return blocks.get(Number(n))[0];
    if(method==='eth_getBlockReceipts'){
      seen.add(n);
      return batches.get(Number(n))[0];
    }
    need(method==='eth_getProof','ordinary methods only');
    if(!keys.length&&point===at(end))return accounts.get(n);
    need(point?.requireCanonical===true&&keys.length>0,'canonical stop');
    const group=tables.get(point.blockHash)?.get(n);
    need(group,'missing historical account');
    const storageProof=keys.map(k=>{
      const p=group.paths.get(k);
      need(group.paths.delete(k),'missing historical key');
      return p;
    });
    return {...group.account,storageProof};
  };
  const result=await prepareWindow(opts,lookup,phase);
  phase('EXACT_COVERAGE');
  need(seen.size===batches.size&&tables.size===result.summary.proofHeights,'unrequested records');
  for(const table of tables.values())for(const group of table.values())
    need(!group.paths.size,'unused storage paths');
  phase('LOCAL_ONLY');
  return Object.freeze({lookup:result.lookup,summary:Object.freeze({...result.summary,
    source:'RETAINED_RESPONSES',liveNodeRequired:false,priorCustodyProved:false})});
}

// Paths are selected by the local operator only. The socket never sees a path.
// Use trusted, quiescent local directories. No pairing, signing or downloads.
export function storedFiles(opts,folder,extra,phase){
  phase('PRIVATE_DIRECTORIES');
  privateDir(extra);
  const files=readdirSync(extra);
  need(files.length>=1&&files.length<=7,'one to seven earlier stops');
  const supplement=new Map();
  let total=0;
  for(const file of files){
    const m=/^slots-([1-9][0-9]{0,3})\.ndjson$/.exec(file);
    need(m&&Number(m[1])<opts.end,'supplement name');
    const raw=one(join(extra,file),8<<20);
    need((total+=raw.length)<=32<<20,'supplement bytes');
    supplement.set(Number(m[1]),raw);
  }
  return storedWindow(opts,openParts(folder),supplement,phase);
}
