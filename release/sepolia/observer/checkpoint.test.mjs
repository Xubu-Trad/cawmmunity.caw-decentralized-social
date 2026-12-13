import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GENESIS,PROVIDERS,readOnlyViews,observeCheckpoint,checkSavedObservation,requireObservedCheckpoint} from './checkpoint.mjs';

const file = name => fileURLToPath(new URL(name,import.meta.url));
const load = name => JSON.parse(readFileSync(file(name),'utf8'));
const header = load('sample-header.json'), parent = load('sample-parent.json');
const age = Number(header.timestamp)+1000;
const clock = () => age;
function source(edit=()=>{}) {
  return async (method,params) => {
    if (method==='eth_chainId') return '0xaa36a7';
    assert.equal(method,'eth_getBlockByNumber');
    const [tag,full] = params;
    assert.equal(full,false);
    const block = structuredClone({
      '0x0':{number:'0x0',hash:GENESIS},finalized:header,
      [header.number]:header,[parent.number]:parent
    }[tag]);
    assert.ok(block);
    edit(block,tag);
    return block;
  };
}
const run = (other,time=clock) => observeCheckpoint({views:[source(),other],clock:time});

test('matches both headers on both providers and drops unrelated response fields',async ()=>{
  const report = await observeCheckpoint({views:[source(b=>{b.transactions=['irrelevant'];}),source()],clock});
  assert.deepEqual(report.header,header);
  assert.deepEqual(report.parent,parent);
  assert.equal(report.number,12329448);
  assert.equal(report.finalityVerified,false);
  assert.equal(report.deploymentEnabled,false);
  const check = checkSavedObservation(report);
  assert.equal(check.headerPairVerified,true);
  assert.equal(check.sourceVerified,false);
  assert.equal(check.observationTimeVerified,false);
  for (const field of ['parent','header','hash','number','chainId','sources','finalityVerified','deploymentEnabled'])
    assert.throws(()=>checkSavedObservation({...report,[field]:true}));
});

test('accepts only an exact reviewed hash and height from the current pair',async()=>{
  const observed = await run(source());
  for (const block of [header,parent]) {
    const number = Number(block.number);
    requireObservedCheckpoint(observed,{number,hash:block.hash});
    for (const target of [{number,hash:GENESIS},{number:number-1,hash:block.hash},
      {number:number+1,hash:block.hash}, {number:1,hash:block.hash}, null])
      assert.throws(()=>requireObservedCheckpoint(observed,target),/Reviewed checkpoint/);
  }
});
test('rejects one source, wrong chain and wrong genesis',async()=>{
  const rpc = source();
  for (const views of [[rpc],[rpc,rpc],[rpc,()=> '0x1']])
    await assert.rejects(observeCheckpoint({views,clock}));
  await assert.rejects(run(source((b,t)=>{if(t==='0x0') b.hash=header.hash;})),/genesis/);
});
test('stops at two valid but different finalized heights, with no fallback',async()=>{
  await assert.rejects(run(source((b,t)=>{if(t==='finalized') Object.assign(b,parent);})),/differ/);
});
test('rejects movement and corruption on each read',async()=>{
  for (const tag of ['finalized',header.number,parent.number]) {
    await assert.rejects(run(source((b,t)=>{if(t===tag) b.gasUsed='0x0';})),/HASH_MISMATCH/);
  }
  await assert.rejects(run(source((b,t)=>{if(t===header.number) Object.assign(b,parent);})));
  await assert.rejects(run(source((b,t)=>{if(t===parent.number) Object.assign(b,header);})));
  await assert.rejects(run(async()=>{throw new Error('offline');}),/offline/);
});
test('enforces freshness at start and completion',async()=>{
  for (const skew of [-31,3601]) await assert.rejects(run(source(),()=>Number(header.timestamp)+skew));
  const times = [age,age+3700];
  await assert.rejects(run(source(),()=>times.shift()));
});
test('transport has a fixed read surface, no ambient credentials or redirects',async()=>{
  const calls=[];
  const views = readOnlyViews(async(url,options)=>{
    calls.push(url);
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    const {id,method,params} = JSON.parse(options.body);
    return Response.json({id,jsonrpc:'2.0',result:await source()(method,params)});
  });
  await assert.rejects(views[0]('eth_sendTransaction',[]),/Unsupported/);
  await observeCheckpoint({views,clock});
  assert.equal(calls.length,10);
  for (const provider of PROVIDERS) assert.equal(calls.filter(p=>p===provider).length,5);
});
test('refuses ambiguous envelopes, duplicate keys, mismatched IDs, oversized bodies and RPC errors',async()=>{
  for (const response of [
    ()=>new Response('{"jsonrpc":"2.0","id":1,"result":0,"result":1}'),
    ()=>new Response('{"jsonrpc":"2.0","id":1,"result":0,"resu\\u006ct":1}'),
    ()=>Response.json({jsonrpc:'2.0',id:2,result:1}),
    ()=>Response.json({jsonrpc:'2.0',id:1,result:1,error:'remote text'}),
    ()=>Response.json({jsonrpc:'2.0',id:1,result:null}),
    ()=>Response.json({jsonrpc:'2.0',id:1,result:'x'.repeat(1048576)}),
    ()=>new Response(Uint8Array.of(255)),()=>new Response(null,{status:503})
  ]) await assert.rejects(readOnlyViews(response)[0]('eth_chainId',[]),/could not supply/);
});
test('CLI is offline by default and rechecks the published observation',()=>{
  const cli = (...args)=>spawnSync(process.execPath,[file('observe.mjs'),...args],{encoding:'utf8'});
  for(const args of [[],['--deployment','x'],['--live','--latest'],['--check',file('sample-header.json')]]) {
    const result = cli(...args);
    assert.equal(result.status,1);
    assert.equal(result.stdout,'');
  }
  const checked = cli('--check',file('observed-2026-12-13.json'));
  assert.equal(checked.status,0,checked.stderr);
  const report = JSON.parse(checked.stdout);
  assert.equal(report.number,12329509);
  assert.equal(report.finalityVerified,false);
});
