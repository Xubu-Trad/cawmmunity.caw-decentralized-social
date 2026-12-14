import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {collect,endpoint,recheck} from './reads.mjs';
import {accountSummary} from './archive.mjs';
import {fixture} from './fixture.mjs';

const data=process.env.CAW_RECOVERY_DATA;
const funded={skip:data?false:'Set CAW_RECOVERY_DATA to the disposable continuity exercise output.'};
const operations=['register','deposit','stake','follow','like','recaw','unstake','withdraw','publish','move'];

async function local(t,handler){
  const calls=[];
  const server=createServer(async(req,res)=>{
    let input='';
    for await(const chunk of req)input+=chunk;
    const message=JSON.parse(input);
    calls.push(message);
    try{
      await handler(message,res);
    }catch{
      res.writeHead(503).end();
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  return {url:'http://127.0.0.1:'+server.address().port,calls};
}

test('operators choose explicit origins, no path, credential, fallback or redirects',async t=>{
  for(const url of ['http://node.example','https://user@node.example','https://node.example/key',
    'https://node.example/?token=abc','file:///tmp/control','https://node.example/#other','http://127.0.0.1']){
    assert.throws(()=>endpoint(url));
  }
  const other=await local(t,(_,res)=>res.end());
  const first=await local(t,(_,res)=>res.writeHead(307,{Location:other.url}).end());
  const rpc=endpoint(first.url);
  await assert.rejects(rpc('eth_sendTransaction',[]));
  assert.equal(first.calls.length,0);
  await assert.rejects(rpc('eth_getProof',[]));
  assert.equal(first.calls.length,1);
  assert.equal(other.calls.length,0);
  await assert.rejects(collect({},[]));
  await assert.rejects(collect({},Array(5).fill(rpc)));
});

test('all ten actions reproduce exactly, including the lost second transaction',funded,async()=>{
  const controls=JSON.parse(readFileSync(join(data,'controls.json')));
  for(const op of operations){
    const context=await fixture(op);
    const {rpc,...input}=context;
    const got=await collect(input,[rpc]);
    assert.equal(got.result.op,op);
    assert.equal(got.result.signingEnabled,false);
    assert.equal(got.result.txHash,controls.outputs[op]);
    assert.ok(got.count<=512 && Buffer.byteLength(got.body)<=1048576);
    const rows=JSON.parse(got.body);
    const off=await recheck(input,rows);
    assert.deepEqual(off,got.result);
    if(op==='publish')assert.equal(off.reports[0].transactionIndex,1);
    const view=accountSummary(off);
    assert.equal(JSON.stringify(view).includes(input.digest),false);
    if(op==='move'){
      const [a]=view.accounts;
      assert.notEqual(a.before.owner,a.after.owner);
      assert.equal(a.after.availableIncludingPending,'38950.0');
      assert.equal(a.after.staked,'50.0');
      assert.equal(a.after.lifetimeStaking,'5000.0');
      assert.equal(a.after.total,'39000.0');
      assert.equal(a.totalChange,'0.0');
    }
  }
});

test('isolated loopback providers, reverse completion order and offline recipient checks',funded,async t=>{
  const {rpc,...input}=await fixture('like');
  const first=await local(t,async({id,method,params},res)=>{
    if(id>2)throw Error('pruned');
    res.end(JSON.stringify({id,jsonrpc:'2.0',result:await rpc(method,params)}));
  });
  const second=await local(t,async({id,method,params},res)=>{
    const result=await rpc(method,params);
    if(method==='eth_call')await wait((5-id%5)*5);
    res.end(JSON.stringify({id,jsonrpc:'2.0',result}));
  });
  const packet=await collect(input,[endpoint(first.url),endpoint(second.url)]);
  assert.deepEqual(packet.attempts,['INCOMPLETE','PASS_WITHIN_SCOPE']);
  assert.deepEqual(first.calls[0],second.calls[0]);
  assert.equal(second.calls.length,packet.requests);
  assert.ok(packet.count>packet.requests,'repeated code and proof reads should be cached');
  for(const {method,params} of second.calls){
    assert.ok(['eth_call','eth_getProof','eth_getCode'].includes(method));
    assert.equal(params.at(-1).requireCanonical,true);
    assert.ok([input.execution.Hash,input.execution.ParentHash].includes(params.at(-1).blockHash));
    assert.ok(!JSON.stringify(params).includes(input.digest));
    assert.ok(!JSON.stringify(params).includes(input.raw));
  }
  const expected=await collect(input,[rpc]);
  assert.equal(packet.body,expected.body);
  const rows=JSON.parse(packet.body);
  const checked=await recheck(input,rows);
  assert.equal(checked.reports[1].name,'evergreen');
  assert.equal(checked.reports[1].change.direct,1600n*10n**18n);
  const bad=structuredClone(rows);
  bad.find(r=>r.request[0]==='eth_getProof').response.balance='0x10';
  for(const broken of [bad,rows.slice(1),[...rows,rows[0]],rows.toReversed()])
    await assert.rejects(recheck(input,broken));
});

test('never join partial sources or accept an incorrect response',funded,async()=>{
  const {rpc,...input}=await fixture('move');
  const part=permitted=>async(m,p)=>{
    if(p.at(-1).blockHash!==permitted)throw Error('missing');
    return rpc(m,p);
  };
  await assert.rejects(collect(input,[part(input.execution.ParentHash),part(input.execution.Hash)]),/INCOMPLETE/);
  const {rpc:raw,...unmodified}=await fixture('move',false);
  await assert.rejects(collect({...unmodified,localAnvil:true},[raw]),/INCOMPLETE/);
  const invalid=async(m,p)=>m==='eth_call'?'0x00':rpc(m,p);
  const oversized=async()=>'0x'+'00'.repeat(524288);
  await assert.rejects(collect(input,[invalid,oversized]),/INCOMPLETE/);
  let requests=0;
  await assert.rejects(collect({...input,digest:'0x'+'00'.repeat(32)},[()=>requests++]),/INCOMPLETE/);
  assert.equal(requests,0);
});
