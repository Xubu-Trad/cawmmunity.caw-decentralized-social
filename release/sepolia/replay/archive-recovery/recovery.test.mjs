import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync,symlinkSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {anchor} from '../onboard/history.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {producer,Missing} from './trie.mjs';
import {collect} from './collect.mjs';
import {list,recoverPeriods} from './periods.mjs';
import {rebuild,persist,directory} from './rebuild.mjs';
import {supply,checkSibling} from './sibling.mjs';
import {identify,limits,json} from './references.mjs';
import {restore,separate} from './recover.mjs';
import {matchReplay} from './bind.mjs';
import {records} from './records.mjs';

const {keccak256,encodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const empty=keccak256('0x80'), zero='0x'+'00'.repeat(32), key='0x'+'01'.repeat(32);
const address='0x'+'ab'.repeat(20), contract='0x6000';
function leaf(k,v){return encodeRlp(['0x20'+keccak256(k).slice(2),v]);}
const storage=leaf(key,encodeRlp('0x0101'));
const storageRoot=keccak256(storage);
const item=leaf(address,encodeRlp(['0x01','0x01ff',storageRoot,keccak256(contract)]));
const root=keccak256(item);
const source=()=>producer(root,{state:[storage,item],codes:[contract]});
function temporary(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-offline-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function none(value){
  for(const name of Object.keys(limits))assert.equal(value[name],false,name);
}

test('hash paths reproduce nonce, balance, code and included and absent words',()=>{
  const p=source();
  const answer=p.response(address,[key,zero]);
  assert.equal(answer.nonce,'0x1');
  assert.equal(answer.balance,'0x1ff');
  assert.equal(p.code(address,answer.codeHash),contract);
  assert.deepEqual(answer.storageProof.map(x=>x.value),['0x101','0x0']);
  const verify=()=>inspectEthereumStateProof(answer,{address,storageKeys:[key,zero],stateRoot:root});
  assert(verify().accountExists);
  answer.storageProof[0].value='0x100';
  assert.throws(verify);
});
test('missing committed nodes are different from proven absence',()=>{
  const absent='0x'+'77'.repeat(20);
  assert.equal(source().response(absent,[]).storageHash,empty);
  const blank=producer(empty,{state:[],codes:[]});
  assert.equal(blank.response(absent,[]).balance,'0x0');
  const p=producer(root,{state:[item],codes:[]});
  assert.throws(()=>p.response(address,[key]),e=>e instanceof Missing && e.digest===storageRoot);
  assert.throws(()=>p.code(address,keccak256(contract)),e=>e instanceof Missing && e.kind==='code');
});
test('wrong key width, code, address and oversized proof batch stop',()=>{
  const p=source();
  assert.throws(()=>p.response(address,['0x01']));
  assert.throws(()=>p.response(address,Array(9).fill(key)));
  assert.throws(()=>p.response(zero,[]));
  assert.throws(()=>p.code(address,key));
  assert.throws(()=>producer(zero,{state:['0x00f'],codes:[]}));
});
test('a valid proof for an unrelated child or parent cannot fill the gap',()=>{
  const p=source().response(address,[key]);
  const request={method:'eth_getProof',name:'sibling-'+storageRoot+'.json',
    params:[address,[key],{blockHash:zero,requireCanonical:true}]};
  assert.equal(checkSibling(p,request,root,zero),storageRoot);
  assert.throws(()=>checkSibling(p,{...request,name:'sibling-'+key+'.json'},root,zero));
  assert.throws(()=>checkSibling(p,request,zero,zero));
  assert.throws(()=>checkSibling(p,request,root,key));
  request.params[2].requireCanonical=false;
  assert.throws(()=>checkSibling(p,request,root,zero));
});
test('commits never overwrite a response and source directories must be distinct',t=>{
  const base=temporary(t), file=join(base,'one');
  persist(file,Buffer.from('before'));
  assert.throws(()=>persist(file,Buffer.from('after')));
  assert.equal(readFileSync(file,'utf8'),'before');
  assert.deepEqual(readdirSync(base),['one']);
  const alias=join(base,'alias');
  symlinkSync(base,alias);
  assert.throws(()=>directory(alias));
  assert.throws(()=>separate(base,base));
  assert.throws(()=>separate(alias,base));
});
test('a different root, duplicate request, or supplied outcome cannot select a replay',async t=>{
  const candidate={kind:'transaction',signingHash:key,sender:address};
  assert.throws(()=>identify('unused',[candidate,candidate]),/duplicate intent/);
  assert.throws(()=>identify('unused',[{...candidate,index:76}]));
  assert.throws(()=>matchReplay(zero,{},{}));
  const result=await restore({start:zero,source:temporary(t)});
  assert.equal(result.firstUnavailable.stage,'historical selection');
  assert.equal(result.stages.headersAndPayloads,'NOT_RUN');
  none(result);
});
test('a sparse folder cannot earn parent-state or replay credit',async t=>{
  const source=temporary(t),out=temporary(t),missing=temporary(t);
  const r=await rebuild(source,missing,out);
  assert.equal(r.status,'INCOMPLETE');
  assert.deepEqual(r.stages,{headersAndPayloads:'INCOMPLETE',parentState:'NOT_RUN',replay:'NOT_RUN'});
  assert.equal(r.firstUnavailable.kind,'missing');
  none(r);
  assert.deepEqual(readdirSync(out),[]);
});
test('history pins have 35 entries and missing bootstrap remains explicit',async t=>{
  const dst=temporary(t);
  assert.equal(list(anchor).length,35);
  assert.equal(list(anchor).at(-1).file,'1432.json');
  assert.throws(()=>list(key));
  let hits=0;
  const first=await recoverPeriods(anchor,dst,[],false,()=>{hits++;});
  assert.equal(first.firstUnavailable,'base.json');
  assert.equal(first.completed,0);
  writeFileSync(join(dst,'base.json'),json({verified:true}));
  const retry=await recoverPeriods(anchor,dst,[],true,()=>{hits++;});
  assert.equal(hits,0);
  assert.equal(retry.attempts[0].status,'REJECTED');
  assert.equal(retry.status,'INCOMPLETE');
  none(retry);
});
test('a refusal stops acquisition at the first attempted input', async t=>{
  let hits=0;
  const result=await collect('blocks',temporary(t),async (url,body,row)=>{
    assert.equal(body.method,'eth_chainId');
    row.http=429;hits++;
    throw Error('test decline');
  });
  assert.equal(hits,1);
  assert.equal(result.firstUnavailable,'12332195/chain');
  assert.equal(result.observations[0].http,429);
  assert.equal(result.status,'INCOMPLETE');
  assert.equal(result.executionVerified,false);
});
test('RPC 4444 is retained independently of HTTP status', async t=>{
  const dir=temporary(t);
  const result=await collect('blocks',dir,async(url,body,row)=>{
    row.http=200;
    return json({jsonrpc:'2.0',id:body.id,error:{code:4444,message:'no state'}});
  });
  assert.equal(result.observations[0].rpcCode,4444);
  assert.equal(result.observations.length,1);
  assert.equal(result.observations[0].http,200);
  assert.equal(result.status,'INCOMPLETE');
  assert.deepEqual(readdirSync(join(dir,'12332195')),[]);
});
test('only explicitly selected public sources can serve the one requested proof',async t=>{
  const path=temporary(t);
  let count=0;
  const fail=()=>count++;
  for(const [mode,service] of [['--online','unknown'],['--file','unused'],['auto','panda']]){
    const r=await supply(12333044,path,mode,service,fail);
    assert.equal(r.status,'INCOMPLETE');
    none(r);
  }
  assert.equal(count,0);
});
test('a changed locked history batch is never promoted',async t=>{
  const src=temporary(t),target=temporary(t);
  writeFileSync(join(src,'base.json'),json({network:'mainnet'}));
  let calls=0;
  const result=await recoverPeriods(anchor,target,[src],true,async()=>{calls++;return Buffer.from('wrong');});
  assert.equal(calls,1);
  assert.equal(result.completed,0);
  assert.deepEqual(result.attempts.map(x=>x.status),['MISSING','REJECTED','INCOMPLETE']);
  assert.deepEqual(readdirSync(target),[]);
});

test('separate record directories can contribute disjoint retained proofs',t=>{
  const earlier=temporary(t),later=temporary(t);
  const path=join(later,'12332195'),file='proof-0-0.json';
  directory(path,true);
  const proof=json(source().response(address,[key]));
  persist(join(path,file),proof);
  const r=records([earlier,later],12332195);
  assert.deepEqual(r.read(file),proof);
  assert.equal(r.active(),1);
  const [a,b]=r.finish();
  assert.equal(a.absent,1);
  assert.equal(a.read,0);
  assert.equal(b.absent,0);
  assert.equal(b.read,1);
  assert.notEqual(a.orderedInputSha256,b.orderedInputSha256);
  assert.throws(()=>r.read(file));
});
test('a present mismatched record is never silently replaced',t=>{
  const first=temporary(t),other=temporary(t),name='proof-0-0.json';
  for(const p of [first,other]){
    const path=join(p,'12332195');
    directory(path,true);
    const proof=source().response(address,[key]);
    if(p===first)proof.nonce='0x12';
    persist(join(path,name),json(proof));
  }
  const r=records([first,other],12332195);
  const p=JSON.parse(r.read(name));
  assert.throws(()=>inspectEthereumStateProof(p,{address,storageKeys:[key],stateRoot:root}));
  assert.equal(r.active(),0);
  assert.equal(r.finish()[1].read,0);
});
test('a missing proof stays missing and record sources may not propose outcomes',t=>{
  const earlier=temporary(t);
  const r=records([earlier],12333044);
  assert.throws(()=>r.read('proof-37-0.json'),e=>e instanceof Missing && e.kind==='record');
  for(const name of ['receipts.json','outcome.json','header.json','unused/../proof-37-0.json'])
    assert.throws(()=>r.read(name));
  assert.equal(r.finish()[0].read,0);
  assert.throws(()=>records([],12333044));
  assert.throws(()=>records([earlier,earlier],12333044));
  assert.throws(()=>records([earlier],1));
});
test('the ordinary proof route cannot silently switch to a stateless source',async t=>{
  const folder=temporary(t),work=temporary(t);
  for(const proofs of [[],[folder],[work],[folder,folder]]){
    const result=await restore({start:anchor,source:folder,destination:work,proofs});
    assert.equal(result.result,'INCOMPLETE');
    assert.equal(result.assembly,'proof-records');
    assert.equal(result.stages.retainedExecution,'NOT_RUN');
    none(result);
    assert.deepEqual(readdirSync(work),[]);
  }
});
