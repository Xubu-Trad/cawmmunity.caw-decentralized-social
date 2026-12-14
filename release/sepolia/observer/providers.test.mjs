import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readOnlyViews,checkSavedObservation} from './checkpoint.mjs';
import {rpc} from './transport.mjs';
import {readFileSync} from 'node:fs';

test('alternate pair is explicit, fixed and preserved in downloaded observations',async()=>{
  const sources=[];
  const views=readOnlyViews(async url=>{
    sources.push(url);
    return Response.json({jsonrpc:'2.0',id:1,result:'0xaa36a7'});
  },'tenderly');
  await Promise.all(views.map(view=>view('eth_chainId',[])));
  assert.deepEqual(sources,['https://ethereum-sepolia-rpc.publicnode.com','https://sepolia.gateway.tenderly.co']);
  const observation=JSON.parse(readFileSync(new URL('observed-2026-12-13.json',import.meta.url)));
  assert.equal(checkSavedObservation({...observation,sources}).headerPairVerified,true);
  assert.throws(()=>checkSavedObservation({...observation,sources:[sources[0],sources[0]]}));
  assert.throws(()=>readOnlyViews(fetch,'https://unknown.invalid'));
});

test('execution diagnostics identify failures without publishing remote messages',async t=>{
  let answer;
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push(url);
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.redirect,'error');
    return answer();
  });
  for (const [reply,hint] of [
    [()=>{throw TypeError('remote text');},'Connection unavailable'],
    [()=>new Response('remote text',{status:429}),'429'],
    [()=>new Response('remote text'),'Invalid, incomplete'],
    [()=>Response.json({jsonrpc:'2.0',id:1,error:{code:-32601,message:'remote text'}}),'RPC error -32601'],
    [()=>Response.json({jsonrpc:'2.0',id:2,result:'x'}),'Invalid RPC envelope']
  ]) {
    answer=reply;
    await assert.rejects(rpc('eth_getBlockByHash',[],'publicnode'),error=>{
      assert.ok(error.message.startsWith('ethereum-sepolia-rpc.publicnode.com · eth_getBlockByHash · '));
      assert.ok(error.message.includes(hint));
      assert.ok(!error.message.includes('remote text'));
      return true;
    });
  }
  assert.deepEqual(calls,Array(5).fill('https://ethereum-sepolia-rpc.publicnode.com'));
  await assert.rejects(rpc('eth_getBlockByHash',[],'https://unknown.invalid'),/Unknown provider/);
  assert.equal(calls.length,5);
});
