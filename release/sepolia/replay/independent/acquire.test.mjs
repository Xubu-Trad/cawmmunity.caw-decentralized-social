import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {acquire,source,snapshot} from './acquire.mjs';

const anchor='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const origin='https://archive.example';
const fixture=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const previous=fixture('../../observer/previous-period.json');
const rotation=fixture('../../observer/rotation.json');
const {at,update,execution}=fixture('../recovery/sepolia.json');
const proof={bootstrap:previous.bootstrap,transitions:[previous.transition,...rotation.transitions],at,update,execution};

function inputs(t){
  const directory=mkdtempSync(join(tmpdir(),'caw-source-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const input=join(directory,'input.json'), destination=join(directory,'acquired');
  writeFileSync(input,JSON.stringify(proof));
  return {input,destination,args:['--online','receipts',origin,anchor,input,destination]};
}

// Minimal labelled placeholders demonstrate why collecting a body cannot
// establish inclusion or replay. Authenticity is a separate offline check.
function archive(t,options={}){
  const calls=[];
  const tx={blockHash:execution.hash,blockNumber:execution.number,transactionIndex:'0x0',hash:'0x'+'11'.repeat(32)};
  const receipt={...tx,transactionHash:tx.hash,...options.receipt};
  const results={
    eth_chainId:'0xaa36a7',
    eth_getBlockByHash:{...execution,transactions:[tx]},
    eth_getBlockReceipts:[receipt],
  };
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,origin);
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    const {id,method,params}=JSON.parse(init.body);
    calls.push([method,params]);
    if(options.answer)return options.answer(id);
    if(method==='debug_executionWitness')
      return Response.json({id,jsonrpc:'2.0',error:{code:-32601}});
    return Response.json({id,jsonrpc:'2.0',result:results[method]});
  });
  return calls;
}

test('archive selection rejects credentials, paths, non-HTTPS and noncanonical URLs',()=>{
  assert.equal(source(origin),origin);
  for(const input of ['http://archive.example','https://127.0.0.1','https://localhost','https://a.internal',
    'https://id:pwd@archive.example',origin+'/key',origin+'?q',origin+'#token',origin+':8443'])
    assert.throws(()=>source(input));
});

test('explicit network opt-in, bounded snapshots and a matching root precede any requests',async t=>{
  const {input,destination,args}=inputs(t);
  const calls=archive(t);
  assert.throws(()=>snapshot(input,16));
  assert.deepEqual(snapshot(input),readFileSync(input));
  await assert.rejects(acquire(args.slice(1)));
  await assert.rejects(acquire(args.with(1,'auto')));
  await assert.rejects(acquire(args.with(3,'0x'+'00'.repeat(32))));
  assert.deepEqual(calls,[]);
  assert.equal(existsSync(destination),false);
});

test('one fixed hash at one origin, no implicit trust, no overwrite',async t=>{
  const {destination,args}=inputs(t);
  const calls=archive(t);
  const record=await acquire(args);
  assert.deepEqual(calls,[['eth_chainId',[]],['eth_getBlockByHash',[execution.hash,true]],
    ['eth_getBlockReceipts',[execution.hash]]]);
  assert.equal(record.status,'ACQUISITION_ONLY');
  for(const key of ['initialTrustEstablished','operatorIndependenceEstablished','executionReplayed',
    'receiptRootVerified','witnessIncluded'])assert.equal(record[key],false);
  assert.deepEqual(JSON.parse(snapshot(join(destination,'acquisition.json'))),record);
  await assert.rejects(acquire(args));
});

test('mismatched receipt labels fail without writing a package',async t=>{
  const {destination,args}=inputs(t);
  const calls=archive(t,{receipt:{transactionIndex:'0x1'}});
  await assert.rejects(acquire(args));
  assert.equal(calls.length,3);
  assert.equal(existsSync(destination),false);
});

test('missing witness fails replay without trying another host or downgrading',async t=>{
  const {destination,args}=inputs(t);
  const calls=archive(t);
  await assert.rejects(acquire(args.with(1,'replay')));
  assert.equal(calls.length,4);
  assert.deepEqual(calls.at(-1),['debug_executionWitness',[execution.number]]);
  assert.equal(existsSync(destination),false);
});

test('ambiguous RPC replies fail before fetching a block',async t=>{
  const {destination,args}=inputs(t);
  const calls=archive(t,{answer:()=>new Response('{"id":1,"jsonrpc":"2.0","result":"0xaa36a7","result":"0xaa36a7"}')});
  await assert.rejects(acquire(args));
  assert.equal(calls.length,1);
  assert.equal(existsSync(destination),false);
});
