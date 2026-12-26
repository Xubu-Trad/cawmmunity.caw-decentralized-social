import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tree} from '../../beacon/header.mjs';
import {fingerprint} from './parent-line.mjs';
import {compact,matches,joined} from './payload-line.mjs';
import {encodeWalk,readWalk} from './payload-store.mjs';
import {connection,take} from './payload-fetch.mjs';
import {sample,rehash} from './payload-fixture.mjs';

const read=n=>JSON.parse(readFileSync(new URL('./renewal/'+n+'.json',import.meta.url)));
const base=read('short').execution;
const word=s=>'0x'+s.repeat(64);
const run=({older,current,parents,copies,now},live=true)=>joined(older,current,parents,copies,now,live);

test('historical Sepolia header agrees with a held beacon parent',()=>{
  const pin='0x254fb80109f84927a3abfe0a63b198954138bb1a1d379492164589904198e1db';
  const b=compact(base,12379341,pin,1797810704);
  assert.equal(rehash(b),pin);
  const path=read('parents').headers;
  const i=path.findIndex(h=>h.slot==='11839679');
  assert.equal(tree(path[i]),'0xfa4340e298717d2f509e306aaefc0f9e107f29acb38382e32a0b01ede568619f');
  assert.equal(tree(path[i]),path[i-1].parent_root);
  matches(b,path[i]);
  assert.throws(()=>matches(b,path[i+1]));
  assert.throws(()=>compact({...base,receiptsRoot:word('d')},12379341,pin,1797810704));
  assert.throws(()=>compact(base,12379342,pin,1797810704));
  assert.throws(()=>compact(base,12379341,pin,1797810704+10800));
});

test('two histories through a rotation, skips and occupied slots without payloads',()=>{
  const a=sample(base);
  a.copies=a.copies.map(c=>{
    const raw=encodeWalk(c);
    return readWalk(raw,fingerprint(raw));
  });
  const {parentLine:p,executionLine:q}=run(a);
  assert.deepEqual([p.headers,p.skipped,p.boundaries,q.blocks,q.retained,q.withoutPayload],
    [253,4,1,189,3,2]);
  assert.equal(q.commitment,'35f77dd484a748a461be1498f0b68b1e45a27ee9a7b44fdc6e49eeac672c8e63');
  assert.equal(q.at,a.now-11);
  a.older.reverse();
  a.now=a.current.point.expires;
  assert.throws(()=>run(a));
  assert.deepEqual(run(a,false).executionLine,q);
});

test('one mismatched or forgotten stop, changed chain or clock always vetoes',()=>{
  const good=sample(base,true);
  for(const change of [
    x=>x.copies.pop(),x=>x.copies.reverse(),x=>x.parents.pop(),
    x=>x.current.tip.hash=word('8'),x=>x.current.tip.height--,
    x=>x.current.point.stateRoot=x.current.tip.stateRoot=word('7'),
    x=>x.older[0].height++,x=>x.older[1].height=x.older[0].height,
    x=>x.older[1].hash=word('4'),x=>x.older[0].hash=word('3'),
    x=>x.copies[0].meta.network=1,x=>x.copies[1].meta.side='a',
    x=>x.copies[0].meta.at=x.now+1,x=>x.copies[1].meta.began=x.current.at+10,
    x=>x.copies[0].meta.at=x.copies[0].meta.began-1,
    x=>{x.now+=150;x.copies[1].meta.at=x.copies[1].meta.began+121},
    x=>x.copies[0].meta.count--,x=>x.copies[1].blocks[1].transactions=[],
    x=>x.copies[1].blocks.splice(2,1),x=>x.copies[0].blocks.push(x.blocks.at(-1)),
    x=>x.copies[1].blocks.reverse(),x=>x.copies[0].blocks[2]=x.blocks[1],
    x=>x.copies[1].blocks[1].timestamp=x.blocks[2].timestamp,
    x=>x.copies[0].blocks[0].hash=word('3'),
    x=>x.copies[1].blocks[2].parentHash=x.blocks[3].parentHash,
    x=>x.copies[0].blocks[3].number='0x00',
    x=>x.copies[0].blocks[5].blockAccessListHash=word('4')
  ]){
    const x=structuredClone(good);
    change(x);
    assert.throws(()=>run(x));
  }
  // Both execution copies and the new hash agree with one another, but
  // disagree with the beacon parent. Endpoint agreement cannot rescue them.
  const fork=structuredClone(good);
  for(const c of fork.copies){
    const b=c.blocks[0];
    b.parentBeaconBlockRoot=word('d');b.hash=rehash(b);
    fork.current.point.hash=fork.current.tip.hash=b.hash;
  }
  assert.throws(()=>run(fork),/execution and consensus/);
  // Link the wrong intermediate history to a new, valid execution tip.
  const lost=structuredClone(good);
  for(const c of lost.copies){
    c.blocks[4].extraData='0xaa';
    for(let i=4;i>=0;i--){
      const b=c.blocks[i];
      b.parentHash=c.blocks[i+1].hash;b.hash=rehash(b);
    }
    lost.current.point.hash=lost.current.tip.hash=c.blocks[0].hash;
  }
  assert.throws(()=>run(lost),/retained height/);
});

test('exact file, duplicate keys, binary and row limits',()=>{
  const raw=encodeWalk(sample(base,true).copies[0]);
  const readAgain=data=>readWalk(data,fingerprint(data));
  assert.throws(()=>readWalk(raw,'1'.repeat(64)));
  for(const bad of [raw.subarray(0,raw.length-1),Buffer.from(raw.toString().replace('{"schema"','{"network":11155111,"schema"')),
    Buffer.from(' '+raw.toString()),Buffer.from('\n'+raw.toString()),Buffer.from([255,10]),
    Buffer.from('[]\n'.repeat(771)),Buffer.from(' '.repeat(4097)+'\n')])
    assert.throws(()=>readAgain(bad));
});

test('read-only collection uses only chain, finalized and verified parent-hash requests',async()=>{
  const a=sample(base,true),start=a.blocks.at(-1),end=a.blocks[0],tip=a.current.tip.slot;
  const params=['a',Number(start.number),start.hash,Number(end.number),end.hash,tip];
  const seen=[];
  const record=(ask,now=()=>a.now)=>take(ask,...params,now);
  const reply=(method,value)=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber'&&value==='finalized')return end;
    assert.equal(method,'eth_getBlockByHash');
    return a.blocks.find(b=>b.hash===value);
  };
  const out=await record((m,v)=>{
    seen.push([m,v]);const b=reply(m,v);
    return typeof b==='string'?b:{...b,transactions:['untrusted'],withdrawals:[]};
  });
  assert.deepEqual(seen,[['eth_chainId',undefined],['eth_getBlockByNumber','finalized'],
    ...a.blocks.slice(1).map(b=>['eth_getBlockByHash',b.hash]),
    ['eth_getBlockByNumber','finalized'],['eth_chainId',undefined]]);
  assert.deepEqual(out.blocks,a.blocks.map(b=>compact(b,Number(b.number),b.hash,a.now)));
  for(let i=0;i<seen.length;++i){
    let j=0;
    await assert.rejects(record((m,v)=>i===j++?null:reply(m,v)));
    assert.equal(j,i+1);
  }
  for(const seq of [[a.now,a.now-1],[a.now,a.now+121],[a.now,NaN]])
    await assert.rejects(record(reply,()=>seq.shift()));
  for(const port of ['https://host','1023','+8500','0000','65536','80','user@host:8500'])
    assert.throws(()=>connection(port));
  const local=connection('8545');
  try{
    for(const args of [['eth_sendRawTransaction'],['eth_getBalance',end.hash],
      ['eth_getBlockByNumber','latest'],['eth_getBlockByHash','name'],['eth_chainId','0xaa36a7']])
      await assert.rejects(local.ask(...args),/read-only/);
  }finally{local.close()}
});
