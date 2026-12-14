import test from 'node:test';
import {once} from 'node:events';
import {createServer,request} from 'node:http';
import assert from 'node:assert/strict';
import {relayHandler} from './http.mjs';

const origin='http://127.0.0.1:34736';
const id='0x'+'a1'.repeat(32),hash='0x'+'b2'.repeat(32);
const path='/status/'+id;
const sensitive='test-content-should-not-appear';
const packet={request:{op:'register'},publicKey:'sample',signature:sensitive};
const body=JSON.stringify(packet);
const json={'content-type':'application/json'};
async function start(t){
  const calls=[];
  const relay={
    async submit(data){calls.push(data); return {id,hash,discard:sensitive};},
    async status(key){calls.push(key);return {id:key,state:'submitted',hash,discard:sensitive};}
  };
  const server=createServer(relayHandler({relay,origin,host:()=> '127.0.0.1:'+server.address().port}));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const run=(method,path,headers={},chunks=[])=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,method,path,headers:{origin,...headers}},res=>{
      let text='';
      res.on('data',chunk=>text+=chunk);
      res.on('end',()=>resolve({code:res.statusCode,text,headers:res.headers}));
    });
    req.on('error',reject);
    for(const chunk of chunks)req.write(chunk);
    req.end();
  });
  return {run,calls,relay};
}

test('preflight, JSON submission, status poll and response allowlist on a loopback listener',async t=>{
  const {run,calls}=await start(t);
  const pre=await run('OPTIONS','/submit',{'access-control-request-method':'POST',
    'access-control-request-headers':'Content-Type'});
  assert.equal(pre.code,204);
  assert.equal(pre.headers['access-control-allow-origin'],origin);
  assert.equal(pre.headers['access-control-allow-credentials'],undefined);
  assert.equal(pre.headers['access-control-allow-methods'],'POST');
  assert.equal(calls.length,0);
  const posted=await run('POST','/submit',json,[body]);
  assert.equal(posted.code,200);
  assert.equal(posted.headers['cache-control'],'no-store');
  assert.equal(posted.headers['access-control-allow-origin'],origin);
  assert.deepEqual(JSON.parse(posted.text),{id,hash});
  const status=await run('GET',path);
  assert.equal(status.code,200);
  assert.deepEqual(JSON.parse(status.text),{id,hash,state:'submitted'});
  assert.deepEqual(calls,[packet,id]);
});

test('reject foreign origin, credentials, wrong routes, wrong methods and unsupported preflights',async t=>{
  const {run,calls}=await start(t);
  for(const headers of [{host:'unexpected.example'},{origin:'null'},{origin:'https://elsewhere.example'},
    {cookie:'test=1'},{authorization:'unexpected'}]){
    const response=await run('GET',path,headers);
    assert.equal(response.code,403);
    assert.equal(response.headers['access-control-allow-origin'],undefined);
  }
  assert.equal((await run('OPTIONS','/submit',{'access-control-request-method':'GET'})).code,403);
  assert.equal((await run('OPTIONS','/submit',{'access-control-request-method':'POST',
    'access-control-request-headers':'authorization'})).code,403);
  assert.equal((await run('GET',path+'?extra=1')).code,404);
  assert.equal((await run('GET','/submit')).code,405);
  assert.equal((await run('POST',path)).code,405);
  assert.equal(calls.length,0);
  assert.throws(()=>relayHandler({origin:'http://public.example',host:'relay.example',
    relay:{submit(){},status(){}}}),/configuration/);
});

test('bound bytes with or without Content-Length and reject ambiguous JSON before dispatch',async t=>{
  const {run,calls}=await start(t);
  const post=(headers,...chunks)=>run('POST','/submit',headers,chunks);
  assert.equal((await post({'content-type':'text/plain'},body)).code,415);
  assert.equal((await post({...json,'content-encoding':'gzip'},body)).code,415);
  for(const chunk of ['{"a":1,"a":2}',Buffer.from([255]),'not JSON'])
    assert.equal((await post(json,chunk)).code,400);
  const large=' '.repeat(16385);
  assert.equal((await post({...json,'content-length':large.length},large)).code,413);
  assert.equal((await post(json,large.slice(0,16384),large.slice(-1))).code,413);
  assert.equal(calls.length,0);
});

test('all failures withhold signed content and upstream details',async t=>{
  const {run,relay}=await start(t);
  for(const [message,code] of [['Invalid signed authorization',400],['Nonce already reserved',409],
    ['Delivery unresolved. '+sensitive,409],['Relay check failed. '+sensitive,422],[sensitive,503]]){
    relay.submit=async()=>{throw Error(message);};
    const res=await run('POST','/submit',json,[body]);
    assert.equal(res.code,code);
    assert.ok(!res.text.includes(sensitive));
  }
  relay.status=async()=>({id,hash,state:sensitive});
  assert.equal((await run('GET',path)).code,503);
});
