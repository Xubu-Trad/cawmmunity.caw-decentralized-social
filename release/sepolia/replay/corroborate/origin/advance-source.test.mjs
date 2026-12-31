import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {observe,main} from './advance-source.mjs';
import {mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pair,sealed} from './advance-held.mjs';
import {material,obtain} from './advance-fetch.mjs';
import {store,open,encode} from './collect.mjs';
import {simulated,historicalNow} from './advance-test-data.mjs';

async function loop(t,handler){
  const calls=[];
  const server=createServer(async(req,res)=>{
    const pieces=[];
    for await(const chunk of req)pieces.push(chunk);
    const body=pieces.length?JSON.parse(Buffer.concat(pieces)):null;
    calls.push([req.method,req.url,body]);
    const {status=200,json,type='application/json'}=handler(req.url,body);
    res.writeHead(status,{'content-type':type});
    res.end(JSON.stringify(json));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return {port:String(server.address().port),calls};
}

test('only explicit clients on different local ports, public controls reject overrides',async()=>{
  const {peer}=simulated();
  for(const args of [
    ['holder-a','8551','8551'],['holder-b','http://localhost:8545','5052'],
    ['holder-a','65536','5052'],['holder-a','80','9000'],['publicnode','8877','8999'],
    ['tenderly',undefined,'5052'],['third'],['holder-a','08545','5052']
  ])await assert.rejects(observe(peer,...args),/explicit profile/);
  await assert.rejects(main(['--public-control','file','digest','holder-a','out']),/profile/);
  await assert.rejects(main(['--local','file','digest','publicnode','out','8000','8001']),/profile/);
});

test('loopback sampling requests only finalized headers and general system contract words',async t=>{
  const {peer,left}=simulated();
  const {chain,before,first,selected}=left.client;
  t.mock.timers.enable({apis:['Date'],now:left.at*1000});
  const beacon={
    '/eth/v1/beacon/genesis':chain,'/eth/v1/node/syncing':before,
    '/eth/v1/beacon/headers/finalized':first,
    ['/eth/v1/beacon/headers/'+selected.data.header.message.slot]:selected
  };
  const cl=await loop(t,url=>({json:beacon[url]}));
  let mode='good',reads=0;
  const el=await loop(t,(path,r)=>{
    const {id,method,params}=r;
    const changed=method==='eth_getBlockByNumber'&&++reads===2&&mode==='changed';
    const result=method==='eth_chainId'?'0xaa36a7':method==='eth_syncing'?mode==='syncing':
      method==='eth_getBlockByNumber'?(changed?{...left.head,number:'0x1'}:left.head):
      method==='eth_getProof'?(params[1].length===1?left.blocks:left.roots):null;
    return {json:{jsonrpc:'2.0',id:mode==='id'?id+1:id,result},
      status:mode==='redirect'?302:200,type:mode==='mime'?'text/html':'application/json'};
  });
  const a=await observe(peer,'holder-a',el.port,cl.port);
  assert.equal(a.source,'holder-a');
  assert.equal(a.head.hash,left.head.hash);
  assert.deepEqual(a.client.selected,selected);
  assert.deepEqual(el.calls.map(x=>x[2].method),[
    'eth_chainId','eth_syncing','eth_getBlockByNumber','eth_getProof','eth_getProof',
    'eth_chainId','eth_syncing','eth_getBlockByNumber']);
  for(const [method,url,x] of el.calls){
    assert.equal(method,'POST');assert.equal(url,'/');
    if(x.method==='eth_getProof'){
      assert(['0x0000f90827f1c53a10cb7a02335b175320002935','0x000f3df6d732807ef1319fb7b8bb8522d0beac02']
        .includes(x.params[0]));
      assert.deepEqual(x.params[2],{blockHash:left.head.hash,requireCanonical:true});
    }else assert.deepEqual(x.params,x.method==='eth_getBlockByNumber'?['finalized',false]:[]);
  }
  assert.equal(cl.calls.length,6);
  for(const [method,path,body] of cl.calls){
    assert(method==='GET'&&Object.hasOwn(beacon,path)&&body===null);
  }
  for(mode of ['changed','syncing','redirect','id','mime']){
    reads=0;
    await assert.rejects(observe(peer,'holder-a',el.port,cl.port),undefined,mode);
  }
});

test('an execution root chosen before replacement, only two GETs and no saved proof on conflicts',async t=>{
  const c=simulated();
  const p=await pair(c,historicalNow,true);
  const temp=mkdtempSync(join(tmpdir(),'test-held-source-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const add=(name,x)=>[join(temp,name),store(join(temp,name),encode(x))];
  const seal=sealed(c,p,p.collected+3);
  const out=join(temp,'result');
  const args=['current',String(c.received),String(c.error),...add('ref',c.peer),...add('a',c.left),
    ...add('b',c.right),...add('proof-first',seal),...add('first',c.prior),out];
  const prefix='/eth/v1/beacon/light_client/';
  const catalog={
    [prefix+'bootstrap/'+p.root]:c.next.start,[prefix+'finality_update']:c.next.frame.tip
  };
  const s=await loop(t,url=>({json:catalog[url]}));
  t.mock.timers.enable({apis:['Date'],now:(seal.at+2)*1000});
  await assert.rejects(obtain([s.port,...args]),/seal must precede/);
  t.mock.timers.setTime(c.next.frame.at*1000);
  assert.equal(s.calls.length,0);
  await assert.rejects(obtain(['https://example.invalid',...args]),/port/);
  await assert.rejects(obtain([s.port,'control',...args.slice(1)]),/mode/);
  const altered=[...args];
  altered[10]='a'.repeat(64);
  await assert.rejects(obtain([s.port,...altered]));
  assert.equal(s.calls.length,0);
  const result=await obtain([s.port,...args]);
  assert.equal(result.initialTrustEstablished,false);
  assert.deepEqual(open(out,result.sha256),c.next);
  assert.deepEqual(s.calls.map(x=>x[1]).sort(),Object.keys(catalog).sort());
  assert(s.calls.every(([m,,body])=>m==='GET'&&body===null));
  const data=c.next.frame.tip.data;
  data.finalized_header.beacon.slot=String(p.finalized+32);
  args[args.length-1]=out+'-late';
  await assert.rejects(obtain([s.port,...args]),/finality changed/);
  assert(!existsSync(out+'-late'));
  data.finalized_header.beacon.slot=String(p.finalized);
  data.signature_slot=String(p.finalized+18000);
  await assert.rejects(material(c.peer,p,c.left.head,path=>catalog[prefix+path]),/update range/);
});
