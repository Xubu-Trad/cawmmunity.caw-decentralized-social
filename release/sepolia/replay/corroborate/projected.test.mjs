import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {resumeReader,collectOne,pair,earlier,later} from './acquire-accounts.mjs';
import {split,one} from './projected.mjs';

const fresh=()=>mkdtempDisposableSync(join(tmpdir(),'caw-pilot-sample-'));
const counts=()=>({fetched:0,retained:0});
const fixed={network:11155111,checkpoint:11833600,execution:later,fingerprint:pair,
  verifiedAncestry:true,signaturesAgree:true,parentHash:'0x'+'ab'.repeat(32)};
test('resume keeps a successful response and never marks an interrupted response complete',async()=>{
  const d=fresh();
  try{
    const totals=counts();
    const first=resumeReader(d.path,'panda',async(method)=>{
      if(method!=='eth_chainId')throw Error('stopped');
      return '0xaa36a7';
    },totals);
    assert.equal(await first('eth_chainId',[]),'0xaa36a7');
    await assert.rejects(first('eth_getBlockByHash',[fixed.parentHash,false]),/stopped/);
    assert.equal(readdirSync(d.path).length,1);
    const again=resumeReader(d.path,'panda',async(method)=>{
      assert.equal(method,'eth_getBlockByHash');
      return {hash:fixed.parentHash};
    },totals);
    assert.equal(await again('eth_chainId',[]),'0xaa36a7');
    assert.equal((await again('eth_getBlockByHash',[fixed.parentHash,false])).hash,fixed.parentHash);
    assert.deepEqual(totals,{fetched:2,retained:1});
  }finally{d.remove()}
});
test('cache identity includes provider, block and method and has no send methods',async()=>{
  const d=fresh();
  try{
    const t=counts();
    let calls=0;
    for(const source of ['panda','thirdweb']){
      const read=resumeReader(d.path,source,async()=>++calls,t);
      for(const method of ['eth_getProof','eth_getBlockByHash']){
        for(const block of [1,2]){
          const a=await read(method,[block]);
          assert.equal(a,await read(method,[block]));
        }
      }
      await assert.rejects(read('eth_sendRawTransaction',[]),/public reads/);
    }
    assert.throws(()=>resumeReader(d.path,'other',async()=>{},t));
    assert.deepEqual([calls,t.fetched,t.retained],[8,8,8]);
  }finally{d.remove()}
});
test('wrong envelope, changed network and retained unrelated block stop before use',async()=>{
  const d=fresh();
  try{
    let calls=0;
    const stub=resumeReader(d.path,'panda',async()=>++calls,counts());
    await stub('eth_chainId',[]);
    const file=join(d.path,readdirSync(d.path)[0]);
    const packet=JSON.parse(readFileSync(file));
    packet.request='0'.repeat(64);
    writeFileSync(file,JSON.stringify(packet));
    await assert.rejects(stub('eth_chainId',[]),/retained request/);
    assert.equal(calls,1);
    await assert.rejects(collectOne(fixed,earlier,async()=> '0x1'),/chain/);
    const mock=resumeReader(d.path,'thirdweb',async m=>m==='eth_chainId'?'0xaa36a7':{hash:fixed.parentHash},counts());
    await mock('eth_chainId',[]);
    await mock('eth_getBlockByHash',[fixed.parentHash,false]);
    const only=resumeReader(d.path,'thirdweb',async()=>assert.fail('no extra request'),counts());
    await assert.rejects(collectOne(fixed,earlier,only),e=>!String(e).includes('no extra request'));
  }finally{d.remove()}
});
test('a projected account list is never taken from a success flag or unrelated slot',async()=>{
  await assert.rejects(one({...fixed,checkpoint:11833632},earlier,{height:earlier}),/restricted history/);
  await assert.rejects(one(fixed,0,{height:0}),/restricted history/);
  await assert.rejects(one(fixed,earlier,{height:earlier,complete:true}));
  assert.throws(()=>split('x','p','p','panda','thirdweb'),/distinct/);
  assert.throws(()=>split('x','p','q','panda','panda'));
});
