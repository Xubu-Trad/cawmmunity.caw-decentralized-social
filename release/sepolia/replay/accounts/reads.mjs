import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {accept} from '../diverse/engines.mjs';

const script=fileURLToPath(new URL('./reads.py',import.meta.url));
const need=ok=>{if(!ok)throw Error('Incomplete account comparison');};
const digest=data=>createHash('sha256').update(data).digest('hex');
const bytes=x=>typeof x==='string' && /^0x(?:[0-9a-f]{2})+$/.test(x);
const hash=x=>bytes(x) && x.length===66;
const address=x=>typeof x==='string' && /^0x[0-9a-fA-F]{40}$/.test(x);
const quantity=x=>typeof x==='string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(x);
const exact=(x,keys)=>need(x && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).sort().join(' ')===keys.split(' ').sort().join(' '));

// The caller has already authenticated the entire ordered proof transcript
// with collect/recheck. Only request fields cross into the second process.
export function queries(rows,anchors,fixture=false){
  need(Array.isArray(rows) && rows.length>0 && rows.length<=512 &&
    anchors.length===2 && anchors.every(x=>x.length===2 && x.every(hash)) &&
    anchors[0][0]!==anchors[1][0] && anchors[0][1]!==anchors[1][1]);
  const points=new Set();
  const selected=rows.map(row=>{
    exact(row,'request response');
    need(Array.isArray(row.request) && row.request.length===2);
    const [method,args]=row.request;
    need(Array.isArray(args));
    const at=args.at(-1);
    exact(at,'blockHash requireCanonical');
    const which=anchors.findIndex(([h])=>h===at.blockHash);
    need(which>=0 && at.requireCanonical===true);
    points.add(which);
    if(method==='eth_getProof'){
      const [addr,keys]=args;
      need(args.length===3 && address(addr) && Array.isArray(keys) && keys.length>=1 &&
        keys.length<=8 && keys.every(hash) && new Set(keys).size===keys.length);
      return [which,[method,addr.toLowerCase(),keys]];
    }
    need(fixture && args.length===2);
    if(method==='eth_getCode'){
      need(address(args[0]));
      return [which,[method,args[0].toLowerCase(),null]];
    }
    exact(args[0],'to data');
    const {to,data}=args[0];
    need(method==='eth_call' && address(to) && bytes(data) && data.length===74);
    return [which,[method,to.toLowerCase(),data]];
  });
  need(points.size===2);
  return selected;
}

// Compare decoded results, not the order or duplication of proof nodes.
// The parent's strict trie and receipt checks are still mandatory.
export function compare(rows,anchors,reply,validated=null){
  const fixture=validated===null;
  const inputs=queries(rows,anchors,fixture);
  exact(reply,'anchors verdict values');
  need(isDeepStrictEqual(anchors,reply.anchors) && Array.isArray(reply.values) && reply.values.length===rows.length);
  if(fixture) need(reply.verdict===null);
  else need(typeof reply.verdict==='string' && /^[a-f0-9]{86}$/.test(reply.verdict) &&
    accept(Buffer.from(reply.verdict,'hex'),validated.requestRoot)===validated.validationResult);
  const counts={before:0,after:0,proofs:0,slots:0,code:0,getters:0};
  const ordered=[];
  for(const [i,[side,[method,addr,keys]]] of inputs.entries()){
    const value=rows[i].response;
    let expected;
    counts[side?'after':'before']++;
    if(method==='eth_getProof'){
      exact(value,'address balance nonce codeHash storageHash storageProof accountProof');
      const {address:who,balance,nonce,codeHash,storageHash,storageProof,accountProof}=value;
      need(address(who) && who.toLowerCase()===addr && quantity(balance) && quantity(nonce) &&
        hash(codeHash) && hash(storageHash) && Array.isArray(accountProof) && accountProof.length>0 &&
        accountProof.every(bytes) && Array.isArray(storageProof) && storageProof.length===keys.length);
      expected={address:addr,balance,nonce,codeHash,storageHash,storageProof:storageProof.map((item,j)=>{
        exact(item,'key value proof');
        need(item.key===keys[j] && quantity(item.value) && Array.isArray(item.proof) && item.proof.every(bytes));
        return {key:item.key,value:item.value};
      })};
      counts.proofs++;
      counts.slots+=keys.length;
    }else{
      need(bytes(value));
      expected=value;
      counts[method==='eth_call'?'getters':'code']++;
    }
    need(isDeepStrictEqual(expected,reply.values[i]));
    ordered.push([inputs[i],expected]);
  }
  need(counts.proofs>=2 && counts.slots>=2);
  return {...counts,matched:rows.length,orderedSha256:digest(JSON.stringify(ordered))};
}

export function readEels({python,source,work,rows,anchors,local,file}){
  need((!!local)!==(!!file));
  const input=JSON.stringify({queries:queries(rows,anchors,!!local),...(file?{file:resolve(file)}:{local})});
  need(Buffer.byteLength(input)<=20*1024*1024);
  const raw=execFileSync(resolve(python),['-B','-P',script],{
    cwd:work,input,timeout:480000,killSignal:'SIGKILL',maxBuffer:20*1024*1024,
    env:{HOME:work,LANG:'C',LC_ALL:'C',PYTHONPATH:resolve(source),PYTHONNOUSERSITE:'1'}
  });
  return JSON.parse(raw);
}
