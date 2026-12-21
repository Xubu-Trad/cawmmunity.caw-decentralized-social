// The operator is a local fixture. Only the remote proofs are observed Sepolia data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempDisposableSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {tree} from '../../beacon/header.mjs';
import {open} from './collect.mjs';
import {inspect,collect,cross,main} from './operator.mjs';

import {at,head,later,origin,point,record,short,snapshot,start} from './operator-fixture.mjs';
const {chain}=record,status=record.before;
const change=(obj,fn)=>{const a=JSON.parse(JSON.stringify(obj));fn(a);return a};

test('local header fixture must match actual Sepolia root and the exact signed head',async()=>{
  const x=await cross(record,origin,point,short,later.at,true);
  assert(x.localAnchorMatches&&x.localFinalizedHeaderMatches);
  assert.equal(x.localSignedSlot,11839680);
  await assert.rejects(cross(record,origin,point,later,later.at,true),/exact local/);
  for(const f of [v=>v.began=at-1,v=>v.began=at+121])
    await assert.rejects(cross(record,change(origin,f),point,short,later.at,true),/anchor/);
  const drift=change(record,v=>{
    v.first.data.header.message.proposer_index='450';
    v.first.data.root=tree(v.first.data.header.message);v.last=v.first;
  });
  await assert.rejects(cross(drift,origin,point,short,later.at,true),/exact local/);
});

test('stale, moving, optimistic and disconnected local clients cannot qualify',()=>{
  for(const f of [x=>x.network=1,x=>x.began-=46,x=>x.chain.data.genesis_fork_version='0x00000000',
    x=>x.before.data.head_slot=String(+head+1),x=>x.before.data.is_syncing=true,
    x=>x.after.data.sync_distance='1',x=>x.before.data.el_offline=true,x=>x.after.data.is_optimistic=true,
    x=>x.after.data.head_slot=String(+head-1),x=>x.before.data.head_slot=String(+head-20),
    x=>x.first.data.canonical=false,x=>x.last=snapshot(later),x=>x.first.finalized=false,
    x=>x.selected.execution_optimistic=true,x=>x.selected.data.header.message.slot='11839617',
    x=>x.selected.data.root=x.first.data.root,x=>x.selected=x.first])
      assert.throws(()=>inspect(change(record,f),at));
  assert.throws(()=>inspect(record,point.expires+1),/one-hour/);
  assert.throws(()=>inspect(record,at-1),/sampling/);
  inspect(record,point.expires+1,true);
});

test('the operator chooses a port, never an archive endpoint',async()=>{
  for(const p of ['0','443','http://invalid','01234','1234/','65536','99999'])
    await assert.rejects(collect(p),/port/);
});

test('isolated client capture uses fixed GETs and refuses redirects, oversize and overwrite',async t=>{
  t.mock.method(Date,'now',()=>at*1000);
  const work=mkdtempDisposableSync(join(tmpdir(),'beacon-local-'));
  const path=join(work.path,'observed.json');
  const rows={'/eth/v1/beacon/genesis':chain,'/eth/v1/node/syncing':status,
    '/eth/v1/beacon/headers/finalized':record.first,'/eth/v1/beacon/headers/11839616':start};
  const calls=[];
  let fail='';
  const s=createServer((req,res)=>{
    calls.push([req.method,req.url,req.headers.authorization,req.headers.cookie]);
    if(fail==='redirect'){res.writeHead(302,{location:'/different'});res.end();return}
    res.setHeader('Content-Type','application/json');
    res.end(fail==='over'?'x'.repeat(8193):JSON.stringify(rows[req.url]));
  });
  try{
    await new Promise((ok,no)=>s.on('error',no).listen(0,'127.0.0.1',ok));
    const port=String(s.address().port);
    const result=await main(['--local-beacon',port,path]);
    assert.deepEqual(open(path,result.fileSha256),record);
    assert(!result.initialTrustEstablished&&!result.independentOperationProved);
    assert.equal(calls.length,6);
    assert(calls.every(([m,u,a,c])=>m==='GET'&&Object.hasOwn(rows,u)&&!a&&!c));
    const given=readFileSync(path);
    await assert.rejects(main(['--local-beacon',port,path]),/EEXIST/);
    assert.deepEqual(readFileSync(path),given);
    fail='redirect';const count=calls.length;
    await assert.rejects(collect(port),/HTTP/);
    assert.equal(calls.length,count+1);
    fail='over';await assert.rejects(collect(port),/bound/);
  }finally{s.close();work.remove()}
});
