// Source a historical payload and pre-state paths, with no stateless fixture or wallet.
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {read} from '../../observer/transport.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {word} from '../../observer/state.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {branches,needed,pathKeys} from './branches.mjs';
import {blocks} from './ancestry.mjs';

const {getAddress,keccak256,decodeRlp,encodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const empty=keccak256('0x');
const origins=new Map([['panda','https://rpc.sepolia.ethpandaops.io'],['thirdweb','https://sepolia.rpc.thirdweb.com']]);
const slots=new Map([[12332195,11789247],[12333044,11790143]]);
const beacon='https://lodestar-sepolia.chainsafe.io';
const account=x=>{assert.ok(typeof x==='string' && /^0x[0-9a-fA-F]{40}$/.test(x));return getAddress(x).toLowerCase()};
const digits=x=>{assert.ok(typeof x==='string' && /^(0|[1-9][0-9]{0,19})$/.test(x));return '0x'+BigInt(x).toString(16)};
const slotWord=x=>{assert.ok(typeof x==='string' && /^0x(?:[a-f0-9]{2}){0,32}$/.test(x));return word(x==='0x'?0:x)};
export function addresses(raw,expected){
  assert.ok(typeof raw==='string' && raw.length<=524288 && keccak256(raw)===expected,'wrong access list hash');
  const rows=decodeRlp(raw);
  assert.ok(Array.isArray(rows) && rows.length && rows.length<=400 && encodeRlp(rows)===raw);
  const seen=new Set();
  let paths=0;
  return rows.map(item=>{
    assert.ok(Array.isArray(item) && item.length===6);
    const [address,writes,reads]=item;
    assert.ok(typeof address==='string' && /^0x[0-9a-f]{40}$/.test(address) && !seen.has(address));
    seen.add(address);
    const keys=[...writes.map(x=>{assert.ok(Array.isArray(x) && x.length===2);return slotWord(x[0])}),...reads.map(slotWord)];
    paths+=keys.length;
    assert.ok(new Set(keys).size===keys.length && keys.length<=256 && paths<=1500);
    return {address,keys};
  });
}

export function payload(doc,header) {
  const p=doc.data.message.payload;
  assert.ok(p.block_hash===header.hash && p.parent_hash===header.parentHash &&
    digits(p.slot_number)===header.slotNumber && digits(p.block_number)===header.number &&
    digits(p.timestamp)===header.timestamp && p.state_root===header.stateRoot &&
    p.receipts_root===header.receiptsRoot && account(p.fee_recipient)===header.miner);
  assert.ok(Array.isArray(p.transactions) && p.transactions.length>0 && p.transactions.length<=512);
  assert.ok(Array.isArray(p.withdrawals) && p.withdrawals.length<=16);
  const withdrawals=p.withdrawals.map(w=>({index:digits(w.index),address:account(w.address),
    validatorIndex:digits(w.validator_index),amount:digits(w.amount)}));
  return {transactions:p.transactions,withdrawals};
}

export async function census(block,provider,dir,online=false) {
  const files=provider==='files';
  assert.ok(slots.has(block) && (origins.has(provider) || (files && !online)),'unsupported control');
  if(online && !existsSync(dir))mkdirSync(dir,{mode:0o700});
  const slot=slots.get(block),hash=blocks.find(t=>t.number===block).hash;
  const pattern={version:1,block,slot,hash,beacon:files?null:beacon,execution:files?null:origins.get(provider)};
  const current=join(dir,'origin.json');
  const store=(file,x)=>writeFileSync(file,JSON.stringify(x)+'\n',{flag:'wx',mode:0o600});
  if(online && !existsSync(current))store(current,pattern);
  // In local-files mode never follow, require or credit an archive's origin claims.
  if(!files)assert.deepEqual({...decode(snapshot(current))},pattern,'source or block changed');
  let id=0,requests=0,last=0;
  const obtain=async(name,get)=>{
    const path=join(dir,name+'.json');
    if(online && !existsSync(path)){
      assert.ok(requests<1100,'request budget exhausted');
      const interval=provider==='panda'?15000:4000;
      await wait(Math.max(0,last+interval-Date.now()));
      last=Date.now();
      const value=await get();
      store(path,value);
      requests++;
    }
    return decode(snapshot(path));
  };
  const rpc=async(name,method,params)=>obtain(name,async()=>{
    const reply=await read(origins.get(provider),{jsonrpc:'2.0',id:++id,method,params});
    if(reply.error)throw Error('RPC '+method+' unavailable, code '+Number(reply.error.code));
    assert.ok(reply.jsonrpc==='2.0' && reply.id===id && reply.result!=null && Object.keys(reply).length===3);
    return reply.result;
  });
  assert.equal(await rpc('chain','eth_chainId',[]),'0xaa36a7');
  const load=async(tag,hash,number)=>{
    const raw=await rpc(tag,'eth_getBlockByHash',[hash,false]);
    const now=Math.floor(Date.now()/1000);
    const tip=verifySepoliaHeader(raw,{number,hash,now,maxAgeSeconds:now,maxFutureSeconds:0});
    return {tip,raw};
  };
  const {tip,raw}=await load('header',hash,block);
  const before=await load('parent',tip.parentHash,block-1);
  assert.equal(tip.timestamp,1655733600+12*slot);
  const doc=await obtain('payload',()=>read(beacon+'/eth/v1/beacon/execution_payload_envelopes/'+slot));
  const body=payload(doc,raw);
  const items=addresses(doc.data.message.payload.block_access_list,raw.blockAccessListHash);
  const rows=decodeRlp(doc.data.message.payload.block_access_list);
  const records=new Map();
  const state=new Set(),codes=new Map(),selector={blockHash:tip.parentHash,requireCanonical:true};
  let words=0,entries=0,size=0;
  const add=node=>{
    if(!state.has(node))size+=(node.length-2)/2;
    assert.ok(size<=16*1024*1024,'size bound');
    state.add(node);
  };
  for(const [i,{address,keys}] of items.entries()){
    if(online && i%50===0)console.error('checked accounts',i,'of',items.length,'requests this run',requests);
    words+=keys.length;
    for(let j=0;j===0 || j<keys.length;j+=8){
      const storageKeys=keys.slice(j,j+8);
      const proof=await rpc('proof-'+i+'-'+j,'eth_getProof',[address,storageKeys,selector]);
      const account=inspectEthereumStateProof(proof,{address,storageKeys,stateRoot:before.tip.stateRoot});
      branches(address,rows[i][1],proof.storageProof,records);
      proof.accountProof.forEach(add);
      for(const s of proof.storageProof)s.proof.forEach(add);
      entries++;
      if(account.accountExists && account.codeHash!==empty && !codes.has(account.codeHash)){
        const code=await rpc('code-'+account.codeHash,'eth_getCode',[address,selector]);
        assert.ok(typeof code==='string' && /^0x(?:[a-f0-9]{2})+$/.test(code) && code.length<=131074);
        assert.equal(keccak256(code),account.codeHash);
        codes.set(account.codeHash,code);
      }
    }
  }
  const plan=pathKeys(needed(records,state));
  for(const {address,hash,key} of plan){
    const proof=await rpc('sibling-'+hash,'eth_getProof',[address,[key],selector]);
    inspectEthereumStateProof(proof,{address,storageKeys:[key],stateRoot:before.tip.stateRoot});
    const exact=proof.storageProof[0].proof.filter(v=>keccak256(v)===hash);
    assert.equal(exact.length,1,'missing committed sibling');
    add(exact[0]);
  }
  const stats={supplementalResponses:plan.length,result:'PRESTATE_PATHS_ONLY',...pattern,transactions:body.transactions.length,accounts:items.length,
    words,proofResponses:entries,uniqueCodes:codes.size,uniqueNodes:state.size,
    parent:tip.parentHash,parentRoot:before.tip.stateRoot,accessListHash:raw.blockAccessListHash,
    executionReplayed:false,initialTrustEstablished:false,operatorIndependenceEstablished:false};
  return {stats,body,header:raw,witness:{headers:[before.tip.rlp],codes:[...codes.values()],state:[...state]}};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,height,provider,path,...extra]=process.argv.slice(2);
    assert.ok(!extra.length && path && ['--online','verify'].includes(mode));
    const {stats}=await census(Number(height),provider,resolve(path),mode==='--online');
    console.log(JSON.stringify(stats,null,2));
  }catch(err){
    console.error('INCOMPLETE. Stop on unavailable data, provider limits or a proof mismatch.');
    process.exitCode=1;
  }
}
