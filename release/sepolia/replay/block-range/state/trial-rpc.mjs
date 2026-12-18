// Explicitly selected offline converter for the old local trials. No
// network. No ordinary reader imports this module or retries through it.
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof,inspectTrieProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {verifyRoles} from './read.mjs';
import {input} from './state.mjs';
import {checkpoint} from './account.mjs';
import {hash,rlp,data,need,tuple} from './trie.mjs';

function decode(b,limit){
  need(Buffer.isBuffer(b)&&b.length>0&&b.length<=limit,'file bounds');
  return new TextDecoder('utf-8',{fatal:true}).decode(b);
}
function rows(b,bytes){
  const lines=decode(b,bytes*16).replace(/\r?\n$/,'').split(/\r?\n/);
  need(lines.length>0&&lines.length<=16,'round');
  return lines.map(s=>{
    need(s&&Buffer.byteLength(s)<=bytes,'line');
    return parseBoundedJson(s,bytes);
  });
}

function keyOf(s){
  need(typeof s==='string'&&/^0x(?:[a-f0-9]{64}|0|[a-f1-9][a-f0-9]{0,62})$/.test(s),'slot');
  return '0x'+s.slice(2).padStart(64,'0');
}
function record(object,keys) {
  need(object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).length===keys.length&&
    keys.every(k=>Object.hasOwn(object,k)),'fields');
}
function convert(raw,address,keys,root,code){
  record(raw,['address','nonce','balance','storageHash','codeHash','accountProof','storageProof']);
  need(Array.isArray(raw.storageProof)&&raw.storageProof.length===keys.length,'count');
  const base={...raw,storageProof:[]};
  const claim=inspectEthereumStateProof(base,{address,stateRoot:root,storageKeys:[]});
  need(claim.proofVerified&&claim.accountExists&&claim.codeHash===code,'program');
  const remaining=new Set(keys),normal=[],retained=[];
  need(remaining.size===keys.length,'duplicate selection');
  let total=0;
  function count(nodes) {
    need(Array.isArray(nodes)&&nodes.length<=65,'proof');
    for(const b of nodes){
      need(typeof b==='string'&&b.length<=2050&&/^0x(?:[a-f0-9]{2})+$/.test(b),'node');
      total+=(b.length-2)/2;
      need(total<=65536,'proof limit');
    }
  }
  count(raw.accountProof);
  for(const row of raw.storageProof){
    record(row,['key','value','proof']);
    const key=keyOf(row.key);
    need(remaining.delete(key),'unrequested or duplicate slot');
    count(row.proof);
    // Classify under a proved storage root, before passing the ordinary
    // subset to its unchanged verifier. A claimed zero cannot select a
    // different proof rule on its own.
    if(row.value==='0x0'){
      const path=inspectTrieProof(claim.storageHash,hash(data(key,32)),row.proof);
      if(path.exists){
        need(path.value==='0x80','trial leaf');
        retained.push(['local-zero-v1',address,key,row.proof]);
        continue;
      }
    }
    base.storageProof.push(row);
    normal.push(key);
  }
  need(!remaining.size,'missing');
  inspectEthereumStateProof(base,{address,stateRoot:root,storageKeys:normal});
  return [base,...retained];
}

// One locally generated round and its corresponding JSON-RPC answers.
// The caller must keep the request order and the pins separately. Permit
// out-of-order delivery, but never ambiguous ids or partial success.
export function trialRound(headers,roles,pins,asked,received){
  verifyRoles(roles,pins.binding);
  const {root,from}=checkpoint(headers,pins);
  need(!from.copies.length,'headers only');
  const blockHash=hash(rlp(from.headers[0].map(v=>data(v))));
  const programs=new Map(roles),answers=new Map(),output=[];
  const requests=rows(asked,4096);
  for(const reply of rows(received,192*1024)){
    record(reply,['jsonrpc','id','result']);
    need(reply.jsonrpc==='2.0'&&Number.isSafeInteger(reply.id)&&!answers.has(reply.id),'response');
    answers.set(reply.id,reply.result);
  }
  for(const request of requests){
    record(request,['jsonrpc','id','method','params']);
    need(request.jsonrpc==='2.0'&&Number.isSafeInteger(request.id)&&request.id>0&&answers.has(request.id)&&
      request.method==='eth_getProof'&&tuple(request.params,3),'request');
    const [address,keys,selector]=request.params;
    record(selector,['blockHash','requireCanonical']);
    need(selector.requireCanonical===true&&selector.blockHash===blockHash,'selected header');
    need(programs.has(address)&&Array.isArray(keys)&&keys.length>0&&keys.length<=16,'role and count');
    for(const key of keys)data(key,32);
    output.push(...convert(answers.get(request.id),address,keys,root,programs.get(address)));
    answers.delete(request.id);
  }
  need(!answers.size,'extra reply');
  return Buffer.from(output.map(r=>JSON.stringify(r)+'\n').join(''));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,p,n,tip,binding,manifest,questions,replies,sep,...headers]=process.argv.slice(2);
    need(mode==='--local-zero-v1'&&sep==='--'&&headers.length>0&&headers.length<=16&&!process.stdout.isTTY&&
      [p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v)),'arguments');
    const pins={point:Number(p),end:Number(n),tip,binding};
    const roles=parseBoundedJson(decode(input(manifest),2048),2048);
    function* files(){for(const h of headers)yield input(h)}
    process.stdout.write(trialRound(files(),roles,pins,input(questions),input(replies)));
  }catch{
    console.error('INCOMPLETE. Verify local trial selection, held pins, requests and reply proofs. Never substitute this for an ordinary proof check.');
    process.exitCode=2;
  }
}
