// Bind new read-only JSON-RPC observations to the fixed historical R-02 case.
// File provenance is recorded, never accepted as an independent trust anchor.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';
import {requireCommitments} from '../receipts/ordered.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {inputs,check} from '../checkpoint-cases/r02/proof.mjs';

const {keccak256,encodeRlp,toBeHex,toQuantity}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
export const HEIGHT=12332195;
const HISTORY='0x0000f90827f1c53a10cb7a02335b175320002935';
export const RING='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const endpoints={
  panda:'https://rpc.sepolia.ethpandaops.io',thirdweb:'https://sepolia.rpc.thirdweb.com',
  tenderly:'https://sepolia.gateway.tenderly.co',publicnode:'https://ethereum-sepolia-rpc.publicnode.com'
};
export const sources=Object.freeze(Object.keys(endpoints));
const reference=inputs();
const target=reference.tipRecord.execution;
const [tip,middle,child]=reference.plan.headers;
const network=['eth_chainId',[]];
const selector=blockHash=>({blockHash,requireCanonical:true});
const prove=(address,slots,hash)=>['eth_getProof',[address,slots.map(n=>toBeHex(n,32)),selector(hash)]];
const byHash=hash=>['eth_getBlockByHash',[hash,false]];
const byNumber=n=>['eth_getBlockByNumber',[toQuantity(n),false]];
const index=Number(target.timestamp)%8191;
export const queries={
  network,block:byHash(target.hash),receipts:['eth_getBlockReceipts',[target.hash]],
  pair:prove(HISTORY,[4679,4740],middle.hash),link:prove(HISTORY,[Number(middle.number)%8191],tip.hash),
  middle:byHash(middle.hash),child:byNumber(12332134),parent:byNumber(12332133),
  tip:byHash(tip.hash),pre:byNumber(HEIGHT-1)
};
export const states={network,before:prove(RING,[index,index+8191],target.parentHash),
  after:prove(RING,[index,index+8191],target.hash)};
const json=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>assert.deepEqual(json(a),json(b));
const exact=(o,names)=>assert.deepEqual(Object.keys(o).sort(),[...names].sort());
const quantity=v=>{
  assert.ok(typeof v==='string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/.test(v),'invalid quantity');
  return BigInt(v);
};
function bytes(s,n){
  assert.ok(typeof s==='string' && /^0x(?:[0-9a-f]{2})*$/.test(s) &&
    (n===undefined||s.length===2+n*2),'invalid bytes');
  return s;
}

// A receipt's consensus bytes exclude RPC metadata. Validate its position and
// block labels separately. No fee, sender identity or wallet claim follows.
export function ordered(block,txs,answers) {
  assert.equal(block.hash,target.hash);
  assert.equal(block.number,target.number);
  assert.equal(block.gasUsed,target.gasUsed);
  assert.equal(block.receiptsRoot,target.receiptsRoot);
  assert.equal(block.transactionsRoot,target.transactionsRoot);
  assert.equal(txs.length,105);
  assert.equal(answers.length,txs.length);
  assert.equal(block.transactions.length,txs.length);
  const pairs=[],ids=new Set();
  let running=0n,logs=0,successful=0;
  function metadata(row,i,hash){
    assert.equal(row.transactionIndex,toQuantity(i));
    assert.equal(row.transactionHash,hash);
    assert.equal(row.blockHash,block.hash);
    assert.equal(row.blockNumber,block.number);
  }
  for(const [i,tx] of txs.entries()) {
    const a=answers[i], hash=keccak256(tx), first=Number(tx.slice(0,4));
    assert.ok(!ids.has(hash));ids.add(hash);
    metadata(a,i,hash);
    assert.equal(hash,block.transactions[i]);
    assert.ok(first>=192 || (first>=1&&first<=4));
    const type=first>=192?0:first;
    assert.equal(a.type,toQuantity(type));
    assert.ok(a.status==='0x0'||a.status==='0x1');
    if(a.status==='0x1')successful++;
    const gas=quantity(a.cumulativeGasUsed);
    assert.ok(gas>running && gas-running===quantity(a.gasUsed),'inconsistent receipt gas');
    running=gas;
    assert.ok(Array.isArray(a.logs));
    const values=a.logs.map(event=>{
      metadata(event,i,hash);
      assert.equal(event.removed,false);
      assert.equal(event.logIndex,toQuantity(logs++));
      if(event.blockTimestamp!==undefined)assert.equal(event.blockTimestamp,block.timestamp);
      assert.ok(Array.isArray(event.topics)&&event.topics.length<=4);
      return [bytes(event.address,20),event.topics.map(t=>bytes(t,32)),bytes(event.data)];
    });
    const payload=encodeRlp([a.status==='0x1'?'0x01':'0x',toBeHex(gas),bytes(a.logsBloom,256),values]);
    pairs.push([hash,type?toBeHex(type)+payload.slice(2):payload]);
  }
  requireCommitments(block,txs,pairs.map(row=>row[1]));
  return {pairs,logs,successful,cumulativeGas:String(running),orderedSha256:sha(JSON.stringify(pairs))};
}

export function bindEngine(rpc,geth,eels,control){
  assert.equal(rpc.pairs.length,control.matched);
  for(const native of [geth,eels]){
    assert.equal(native.hash,target.hash);
    assert.equal(native.receiptsRoot,target.receiptsRoot);
    same(native.receipts.map(r=>[r.transactionHash,r.receipt]),rpc.pairs);
  }
  for(const k of ['logs','successful','orderedSha256','cumulativeGas'])assert.equal(rpc[k],control[k]);
  assert.equal(BigInt(control.blockGas),BigInt(target.gasUsed));
  // The Amsterdam header uses max(execution gas, state gas), not the billed sum.
  assert.equal(BigInt(control.blockGas),[control.executionGas,control.stateGas].map(BigInt).reduce((a,b)=>a>b?a:b));
  return {receipts:rpc.pairs.length,orderedSha256:rpc.orderedSha256,rawReceiptComparison:true};
}

export function stateRows(data,anchors) {
  assert.equal(anchors.length,2);
  return ['before','after'].map((key,i)=>{
    const [hash,stateRoot]=anchors[i],request=states[key],response=data[key];
    const [address,storageKeys,at]=request[1];
    assert.equal(at.blockHash,hash);
    assert.equal(response.address.toLowerCase(),RING);
    assert.ok(inspectEthereumStateProof(response,{address,storageKeys,stateRoot}).accountExists);
    if(i===1){
      assert.equal(response.storageProof[0].value,target.timestamp);
      assert.equal(toBeHex(BigInt(response.storageProof[1].value),32),target.parentBeaconBlockRoot);
    }
    return {request,response};
  });
}

// Compare the record with the exact requests. A recorded failure is distinct
// from a deleted response. Only the former can be reported as provider coverage.
export function readGroup(dir,source,plan){
  assert.ok(sources.includes(source));
  const bytes=snapshot(join(dir,'observation.json'));
  const record=decode(bytes);
  exact(record,['source','endpoint','checked','independentOperator','results']);
  assert.equal(record.checked,false);
  assert.equal(record.source,source);
  assert.equal(record.endpoint,endpoints[source]);
  assert.equal(record.independentOperator,false);
  exact(record.results,Object.keys(plan));
  const data={},missing=[],times=[];
  for(const [name,request] of Object.entries(plan)){
    const meta=record.results[name],file=join(dir,name+'.json');
    same([meta.method,meta.params],request);
    const when=Date.parse(meta.at);
    assert.ok(Number.isSafeInteger(when)&&when>=Number(target.timestamp)*1000&&when<=Date.now(),
      'unusable observation timestamp');
    times.push(when);
    if(meta.sha256===undefined){
      assert.equal(existsSync(file),false);
      const keys=['method','params','at'];
      if('rpcError' in meta){
        exact(meta,[...keys,'rpcError']);
        assert.ok(Number.isSafeInteger(meta.rpcError));
      }else if('failure' in meta){
        assert.match(meta.failure,/^[A-Za-z_][A-Za-z_0-9]{0,69}$/);
        if('http' in meta){
          assert.ok(Number.isInteger(meta.http)&&meta.http>=300&&meta.http<600);
          assert.equal(meta.failure,'HTTPError');
          keys.push('http');
        }
        exact(meta,[...keys,'failure']);
      }else{
        exact(meta,[...keys,'null']);
        assert.equal(meta.null,true);
      }
      missing.push({name,code:meta.rpcError??meta.http??'unavailable'});
      continue;
    }
    exact(meta,['method','params','at','sha256','bytes']);
    const raw=snapshot(file,4*1048576);
    assert.equal(meta.bytes,raw.length);
    assert.equal(meta.sha256,sha(raw));
    const rpc=decode(raw);
    exact(rpc,['id','jsonrpc','result']);
    assert.equal(rpc.jsonrpc,'2.0');
    assert.equal(rpc.id,1); assert.ok(rpc.result!=null);
    data[name]=rpc.result;
  }
  assert.equal(data.network,'0xaa36a7');
  return {data,missing,recordSha256:sha(bytes),earliest:Math.min(...times),latest:Math.max(...times)};
}

export function readProvider(folder,source) {
  const main=readGroup(join(folder,source),source,queries);
  const state=readGroup(join(folder,'state',source),source,states);
  const {data:d}=main;
  assert.ok(main.missing.every(x=>x.name==='pair'||x.name==='link'),'missing receipt or header');
  assert.ok(state.missing.every(x=>x.name==='before'||x.name==='after'));
  const now=Math.floor(Date.now()/1000);
  const project=(header,ref)=>{
    const block=Object.fromEntries(Object.keys(ref).map(key=>[key,header[key]]));
    verifySepoliaHeader(block,{now,number:ref.number,hash:ref.hash,maxAgeSeconds:now,maxFutureSeconds:0});
    same(block,ref);
    return block;
  };
  const headers=[project(d.tip,tip),project(d.middle,middle),project(d.child,child)];
  const parent=project(d.parent,reference.parent);
  const execution=project(d.block,target);
  const before=verifySepoliaHeader(d.pre,{number:HEIGHT-1,hash:execution.parentHash,
    now,maxAgeSeconds:now,maxFutureSeconds:0});
  const anchors=[[before.hash,before.stateRoot],[execution.hash,execution.stateRoot]];
  // Inspect all responses, even if the provider could not supply a second path.
  if(d.link)inspectEthereumStateProof(d.link,{address:HISTORY,storageKeys:queries.link[1][1],stateRoot:tip.stateRoot});
  if(d.pair)inspectEthereumStateProof(d.pair,{address:HISTORY,storageKeys:queries.pair[1][1],stateRoot:middle.stateRoot});
  for(const [i,key] of ['before','after'].entries())if(state.data[key])
    inspectEthereumStateProof(state.data[key],{address:RING,storageKeys:states[key][1][1],stateRoot:anchors[i][1]});
  const missing=[...main.missing,...state.missing];
  const rows=state.missing.length?null:stateRows(state.data,anchors);
  return {source,data:d,anchors,rows,headers,parent,execution,
    coverage:{source,status:missing.length?'INCOMPLETE':'INPUTS_PRESENT',missing,
      history:main.recordSha256,state:state.recordSha256,
      recordedFrom:new Date(Math.min(main.earliest,state.earliest)).toISOString(),
      recordedUntil:new Date(Math.max(main.latest,state.latest)).toISOString()}};
}

export function linked(a,b) {
  assert.notEqual(a.source,b.source);
  assert.ok(a.data.link&&a.data.pair&&b.data.link&&b.data.pair);
  const original=inputs();
  return {...original,plan:{...original.plan,headers:a.headers,proofs:[a.data.link]},
    tipRecord:{...original.tipRecord,execution:a.execution},
    parent:a.parent,pairs:[a.data.pair,b.data.pair]};
}

export async function links(a,b){
  const forward=linked(a,b),reverse=linked(b,a);
  const left=await check(forward),right=await check(reverse);
  same(left,right);
  // Exercise both first-hop observations. This is one shared chain path.
  return {data:forward,verified:left};
}
