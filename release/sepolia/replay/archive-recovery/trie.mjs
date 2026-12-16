// Turn the hash-addressed nodes of a retained stateless witness into
// ordinary EIP-1186 responses. This is a producer, never a proof verifier.
// The project's separate trie verifier checks every claim against the
// selected parent header before any reconstructed proof becomes an input.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const {keccak256,decodeRlp,encodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const emptyTrie=keccak256('0x80'), emptyCode=keccak256('0x');
const word=/^0x[0-9a-f]{64}$/;
const address=/^0x[0-9a-f]{40}$/;
const quantity=x=>{
  assert(typeof x==='string' && /^0x(?:[0-9a-f]{2}){0,32}$/.test(x) && !x.startsWith('0x00'));
  return x==='0x'?'0x0':'0x'+BigInt(x).toString(16);
};

export class Missing extends Error {
  constructor(kind,digest) {
    super(kind+' unavailable');
    this.kind=kind;
    this.digest=digest;
  }
}

function table(items,limit){
  assert(Array.isArray(items) && items.length<=limit);
  const out=new Map();
  for(const v of items){
    assert(typeof v==='string' && v.length<=131074 && /^0x(?:[0-9a-f]{2})+$/.test(v));
    const hash=keccak256(v);
    assert(!out.has(hash)||out.get(hash)===v);
    out.set(hash,v);
  }
  return out;
}

function path(root,hash,nodes){
  const proof=[];
  const absent={proof,value:null};
  if(root===emptyTrie)return absent;
  const key=hash.slice(2);
  let ref=root,i=0;
  for(let depth=0;depth<66;depth++){
    let branch;
    if(Array.isArray(ref)){
      // Short children are part of their parent's RLP, not proof records.
      assert(encodeRlp(ref).length<66);
      branch=ref;
    }else{
      assert(word.test(ref));
      const raw=nodes.get(ref);
      if(!raw)throw new Missing('node',ref);
      assert(!depth || raw.length>=66);
      proof.push(raw);
      branch=decodeRlp(raw);
      assert(Array.isArray(branch) && encodeRlp(branch)===raw);
    }
    if(branch.length===17){
      if(i===key.length)return branch[16]==='0x'?absent:{value:branch[16],proof};
      ref=branch[Number.parseInt(key[i++],16)];
      if(ref==='0x')return absent;
      continue;
    }
    assert(branch.length===2 && typeof branch[0]==='string');
    const flags=Number.parseInt(branch[0][2],16);
    assert(flags>=0 && flags<=3 && ((flags&1) || branch[0][3]==='0'));
    const nibbles=branch[0].slice(flags&1?3:4);
    if(!key.startsWith(nibbles,i))return absent;
    i+=nibbles.length;
    if(flags&2)return i===key.length?{value:branch[1],proof}:absent;
    assert(nibbles.length && i<=key.length);
    ref=branch[1];
  }
  throw Error('nonterminating path');
}

export function producer(root,{state,codes}) {
  assert(word.test(root));
  const nodes=table(state,65536),contracts=table(codes,8192);
  const accountCache=new Map();
  function account(addr){
    if(accountCache.has(addr))return accountCache.get(addr);
    const {proof,value}=path(root,keccak256(addr),nodes);
    const fields=value===null?['0x','0x',emptyTrie,emptyCode]:decodeRlp(value);
    assert(Array.isArray(fields) && fields.length===4);
    const [nonce,balance,storageHash,codeHash]=fields;
    assert(word.test(storageHash) && word.test(codeHash));
    const record={address:addr,accountProof:proof,nonce:quantity(nonce),balance:quantity(balance),
      storageHash,codeHash};
    accountCache.set(addr,record);
    return record;
  }
  function response(addr,keys){
    assert(address.test(addr) && Array.isArray(keys) && keys.length<=8);
    const entry=account(addr);
    const storageProof=keys.map(key=>{
      assert(word.test(key));
      const {proof,value}=path(entry.storageHash,keccak256(key),nodes);
      return {key,value:value===null?'0x0':quantity(decodeRlp(value)),proof};
    });
    const answer={...entry,storageProof};
    inspectEthereumStateProof(answer,{address:addr,storageKeys:keys,stateRoot:root});
    return answer;
  }
  function code(addr,hash){
    assert(address.test(addr) && word.test(hash) && hash!==emptyCode);
    assert.equal(account(addr).codeHash,hash);
    const bytes=contracts.get(hash);
    if(!bytes)throw new Missing('code',hash);
    return bytes;
  }
  return {response,code,codeCount:contracts.size,nodeCount:nodes.size};
}
