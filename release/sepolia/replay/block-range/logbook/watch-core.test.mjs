import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ordinary} from '../state/pieces.mjs';
import {hash,data,rlp} from '../state/trie.mjs';
import {observe,recheck,compare} from './watch-core.mjs';
import {unpack} from './recover.mjs';
import {fixture} from './splice-fixture.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {earlier,later}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

function dataAt({settings,round,held}){
  const {blocks,proofs}=unpack([held[1],held[3]],settings.end);
  const entry={settings,round,tip:blocks.get(settings.end)[0].hash.slice(2)};
  const calls=[];
  const serve=async (method,args)=>{
    calls.push([method,args]);
    const [a,b,n]=args;
    if(method==='eth_chainId'){assert(!args.length);return '0xaa36a7'}
    if(method==='eth_getBlockByNumber'){
      assert.equal(args.length,2);assert.equal(b,false);
      return structuredClone(blocks.get(Number(a))[0]);
    }
    assert.equal(method,'eth_getProof');assert.equal(args.length,3);
    assert.deepEqual(b,[]);assert.equal(Number(n),settings.end);
    return structuredClone(proofs.find(row=>row.address===a));
  };
  return {entry,blocks,proofs,calls,serve};
}
async function paired(){
  const a=dataAt(earlier),b=dataAt(later);
  const old=await observe(a.entry,null,a.serve);
  b.blocks.delete(11);
  const next=await observe(b.entry,old,b.serve);
  return {a,b,old,next};
}
test('observer has no receipts, no slots and only the replacement tip remains online',async()=>{
  const {a,b,old,next}=await paired();
  assert.equal(old.reference,earlier.reference);
  assert.equal(next.reference,later.reference);
  assert.equal(a.calls.length,18);
  assert.equal(b.calls.length,8);
  assert.deepEqual(b.calls.filter(([m])=>m==='eth_getBlockByNumber').map(([,p])=>p[0]),['0xc','0xc']);
  const report=compare(next,old);
  assert.equal(report.checkedProgramProofs,8);
  for(const field of ['controlOfSourceProved','authenticatedOrigin','independentCustody',
    'publicFinality','builderOutageProved','selectedNameRequested','release'])assert.equal(report[field],false);
  for(const s of [old.round,next.round,old.reference,next.reference,old.seal,next.seal,old.tip,next.tip])
    assert(!JSON.stringify(b.calls).includes(s),'private comparisons must never reach a source');
  assert.equal(compare(old).priorBlocks,0);
});

test('stale or mixed observer files refuse before the first call',async()=>{
  const {old,next}=await paired(),b=dataAt(later);
  for(const bad of [{...old,round:next.round},{...old,tip:next.tip},{...old,reference:next.reference},
      {...old,headers:next.headers},{...old,programs:next.programs},{...old,seal:next.seal},
      {...old,headers:old.headers.subarray(1)},{...old,programs:old.programs.subarray(2)}])
    await assert.rejects(observe(b.entry,bad,b.serve));
  await assert.rejects(observe(b.entry,next,b.serve),/rollback/);
  await assert.rejects(observe(dataAt(earlier).entry,next,b.serve),/rollback/);
  await assert.rejects(observe({...b.entry,round:old.round},old,b.serve));
  await assert.rejects(observe({...b.entry,tip:old.tip},old,b.serve));
  await assert.rejects(observe({...b.entry,settings:{...b.entry.settings,binding:old.seal}},old,b.serve));
  assert.equal(b.calls.length,0);
  assert.throws(()=>compare(old,next));
  assert.throws(()=>compare({...next,seal:old.seal},old));
});

test('a self-consistent fork is valid in isolation and conflicts with the earlier point',async()=>{
  const {old}=await paired(),b=dataAt(later);
  let prev;
  for(const height of [11,12]){
    const row=b.blocks.get(height)[0],parts=ordinary(row);
    if(prev)parts[0]=row.parentHash=prev;
    parts[12]=row.extraData='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
    row.hash=prev=hash(rlp(parts.map(x=>data(x))));
  }
  const fork={...b.entry,tip:prev.slice(2)};
  const alternate=await observe(fork,null,b.serve);
  recheck(alternate);
  assert.throws(()=>compare(alternate,old),/point lost/);
  await assert.rejects(observe(fork,old,b.serve),/retained boundary/);
  await assert.rejects(observe(b.entry,old,b.serve),/predecessor changed/);
});

test('a changed terminal block, unavailable proof or storage answer cannot silently pass',async()=>{
  const {old}=await paired();
  for(const alter of ['first-chain','second-chain','moved-tip','missing','path','extra','slots','full','wrong-proof','duplicate']){
    const b=dataAt(later);
    let reads=0,chains=0;
    const route=async (m,args)=>{
      const row=await b.serve(m,args);
      if(m==='eth_chainId'){
        if(++chains===(alter==='first-chain'?1:alter==='second-chain'?2:0))return '0x1';
      }else if(m==='eth_getBlockByNumber'){
        if(++reads===2&&alter==='moved-tip')return dataAt(earlier).blocks.get(11)[0];
        if(alter==='full')row.transactions=[{hash:row.hash}];
      }else{
        if(alter==='missing')throw Error('outage');
        if(alter==='path')row.accountProof=[];
        if(alter==='extra')row.storageProof=[{}];
        if(alter==='slots')delete row.storageProof;
        if(alter==='wrong-proof')row.address='0x'+'4'.repeat(40);
        if(alter==='duplicate')return b.proofs[0];
      }
      return row;
    };
    await assert.rejects(observe(b.entry,old,route));
  }
});
