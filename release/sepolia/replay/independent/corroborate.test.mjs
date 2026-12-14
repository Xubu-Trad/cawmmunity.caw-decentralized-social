import test from 'node:test';
import assert from 'node:assert/strict';
import {corroborate} from './corroborate.mjs';
import {snapshot} from './acquire.mjs';

const link=new URL('link.json',import.meta.url);
const beacon='0xed2e6e28caefa37b65bce61616ad553996d3c1a7a049ed1d1fef562f4a184a67';
const execution='0x1b8ceb9465d35b130e664f1d39b40d411f132e1598f59b6c5d57a9d3f089ff33';
const args=['--online',beacon,execution,link,'https://beacon.example','https://one.example','https://two.example'];
const fixture=JSON.parse(snapshot(link));
function response(){
  return {execution_optimistic:false,finalized:true,data:{root:beacon,canonical:true,
    header:{message:structuredClone(fixture.bootstrap.data.header.beacon)}}};
}

test('no network before independent pins, distinct origins and opt-in',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected network');});
  await assert.rejects(corroborate(args.slice(1)));
  await assert.rejects(corroborate(args.with(6,args[5])));
  await assert.rejects(corroborate(args.with(4,'http://beacon.example')));
  await assert.rejects(corroborate(args.with(1,'0x'+'01'.repeat(32))));
  await assert.rejects(corroborate(args.with(2,'0x'+'02'.repeat(32))));
  assert.equal(fetch.mock.callCount(),0);
});

test('beacon must be finalized, canonical, non-optimistic and hash to the supplied root',async t=>{
  const calls=[];
  let reply;
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    return Response.json(reply);
  });
  for(const mutate of [
    r=>r.finalized=false,r=>r.data.canonical=false,r=>r.execution_optimistic=true,
    r=>r.data.root=execution,r=>r.data.header.message.body_root=execution
  ]){
    reply=response();
    mutate(reply);
    await assert.rejects(corroborate(args));
  }
  assert.deepEqual(calls,Array(5).fill(args[4]+'/eth/v1/beacon/headers/11790368'));
});

test('a finalized label on the pinned parent does not cover both successors',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(!init.body)return Response.json(response());
    const {id,method,params}=JSON.parse(init.body);
    requests.push([url,method,params]);
    return Response.json({id,jsonrpc:'2.0',result:method==='eth_chainId'?'0xaa36a7':fixture.headers[0]});
  });
  await assert.rejects(corroborate(args),/Incomplete checkpoint corroboration/);
  for(const origin of args.slice(-2))
    assert.deepEqual(requests.filter(([url])=>url===origin),[
      [origin,'eth_chainId',[]],[origin,'eth_getBlockByNumber',['finalized',false]]]);
});
