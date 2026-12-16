// Feed an RLP block stream and an unordered account-node store to two
// separate, read-only sources. Deliberately withhold the name until both stop.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {readFileSync,rmSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {receive,ordinaryBlocks,ordinaryNodes} from './ordinary.mjs';
import {executable} from './tip.mjs';
import {localArchive} from './collect.mjs';

const [reader,decoder,server,lock,original,tip,withheld,old,...more]=process.argv.slice(2);
assert(old&&!more.length);
const folder=mkdtempSync(join(tmpdir(),'ordinary-rpc-'));
const output=join(folder,'offline');
const sha=b=>createHash('sha256').update(b).digest('hex');
const changed=h=>h.slice(0,-1)+(h.endsWith('0')?'1':'0');
const processes=new Set(),failed=[],stopped=[];
async function start(args,input){
  const child=spawn(resolve(server),args,{stdio:['pipe','pipe','inherit'],env:{},cwd:folder});
  const exit=once(child,'exit');
  processes.add(child);
  child.stdin.end(input);
  const [line]=await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('server start')})]);
  const read=localArchive(line.toString().trim());
  return {read,async stop(){
    assert(child.kill('SIGTERM'));
    await exit;
    processes.delete(child);
    await assert.rejects(read('eth_chainId',[]));
    stopped.push(args[0]);
  }};
}
const counters={},blocks=[],proofs=[],targets=[];
function capture(tag,fn){
  counters[tag]={};
  return async(method,params)=>{
    const counts=counters[tag];
    counts[method]=(counts[method]??0)+1;
    if(method==='eth_getBlockByNumber'){
      assert.equal(tag,'bodies');assert.equal(params[1],true);
      assert.equal(params[0],'0x'+(170-blocks.length).toString(16));
    }else if(method==='eth_getProof'){
      assert.equal(tag,'state');assert.deepEqual(stopped,['blocks']);
      assert.deepEqual(params.slice(1),[[],'0xaa']);
      targets.push(params[0]);
    }else assert.equal(method,'eth_chainId');
    const value=await fn(method,params);
    if(method==='eth_getBlockByNumber')blocks.push(value);
    if(method==='eth_getProof')proofs.push(value);
    return value;
  };
}
async function reject(name,test){
  await assert.rejects(test,e=>e.status===1&&e.stdout?.length===0&&e.stderr?.toString().startsWith('INCOMPLETE.'));
  failed.push(name);
}

try{
  const before=readFileSync(join(original,'blocks.rlp'));
  const store=readFileSync(join(original,'end.nodes'));
  const blocksAPI=await start(['blocks'],before);
  const tail=await blocksAPI.read('eth_getBlockByNumber',['0xaa',true]);
  const stateAPI=await start(['proofs','0xaa',tail.stateRoot],store);
  for(const [s,m,args] of [
    [blocksAPI,'eth_getBlockByHash',[tip,false]],
    [blocksAPI,'eth_getRawTransactionByHash',[tip]],
    [blocksAPI,'eth_getTransactionReceipt',[tip]],
    [blocksAPI,'eth_getProof',['0x'+'00'.repeat(20),[],'0xaa']],
    [stateAPI,'eth_getBlockByNumber',['0xaa',true]],
    [stateAPI,'eth_getProof',['0x'+'00'.repeat(20),[],'0x61']],
    [stateAPI,'eth_getProof',['0x'+'00'.repeat(20),['0x0'],'0xaa']]
  ])await assert.rejects(s.read(m,args));
  const acquired=await receive(reader,decoder,lock,capture('bodies',blocksAPI.read),
    capture('state',stateAPI.read),170,tip,output,which=>which==='blocks'?blocksAPI.stop():stateAPI.stop());
  assert.equal(processes.size,0);
  assert.deepEqual(counters,{bodies:{eth_chainId:1,eth_getBlockByNumber:170},state:{eth_chainId:1,eth_getProof:4}});
  const after=readFileSync(join(output,'blocks.rlp'));
  const nodes=join(output,'end.nodes');
  assert(after.equals(before)&&readFileSync(nodes).equals(store));
  const at=(n,name)=>executable(reader,lock,'--rewind',170,tip,n,nodes,after,name);
  const first=at(97,'nightjar'),second=at(97,'daybreak');
  assert.deepEqual(first.Earlier,second.Earlier);
  assert.deepEqual(first.Verified,second.Verified);
  assert.equal(first.Verified.contractsMatched,4);
  assert.equal(first.Digest,acquired.endReport);
  assert.equal(first.Earlier.Derived.head,old);
  assert.equal(first.Earlier.EarlierAccountProof,false);
  assert.equal(first.Earlier.WorldStateProved,false);
  assert.equal(first.Verified.escrow,'0');
  const {contractsMatched:matched,...record}=first.Earlier.Derived;
  assert.equal(matched,0);
  assert.equal(record.escrow,'145000000000000000000000');
  assert.equal(record.totalCredit,'144800000000000000000000');
  assert.equal(record.totalStaked,'200000000000000000000');
  const pre=at(19,'nightjar').Earlier.Derived.names.nightjar;
  const post=at(20,'nightjar').Earlier.Derived.names.nightjar;
  assert.notEqual(pre.owner,post.owner);
  assert.equal(pre.Epoch,'1');assert.equal(post.Epoch,'2');
  assert.deepEqual(pre.posts,post.posts);
  assert.equal(record.names.nightjar.owner,post.owner);
  // The older commitments are used only as an oracle after the name query.
  const independent=JSON.parse(execFileSync(resolve(reader),['97',old,resolve(lock)],
    {input:readFileSync(withheld),env:{},stdio:['pipe','pipe','pipe']}));
  const {contractsMatched:held,...test}=independent.Verified;
  assert.equal(held,4);
  assert.deepEqual(record,test);

  // Mutate the ordinary RPC values before conversion, not a stored digest.
  const B=blocks.at(-1);
  const tx=b=>b.transactions[0];
  const blockCase=async(name,edit)=>{
    const mutated=structuredClone(B);
    edit(mutated);
    await reject(name,()=>ordinaryBlocks(decoder,async m=>m==='eth_chainId'?'0xaa36a7':mutated,1,1,B.hash));
  };
  for(const k of ['from','hash','blockHash','r','s','input'])
    await blockCase('transaction '+k,b=>tx(b)[k]=changed(tx(b)[k]));
  await blockCase('omitted transaction',b=>b.transactions=[]);
  await blockCase('extra transaction',b=>b.transactions.push(tx(b)));
  await blockCase('position',b=>tx(b).transactionIndex='0x1');
  await blockCase('height label',b=>tx(b).blockNumber='0x2');
  await blockCase('changed state',b=>b.stateRoot=changed(b.stateRoot));
  await blockCase('missing withdrawals',b=>delete b.withdrawals);
  const proofCase=async(name,edit)=>{
    const data=structuredClone(proofs);
    edit(data);
    await reject(name,()=>ordinaryNodes(decoder,async m=>m==='eth_chainId'?'0xaa36a7':data.shift(),170,tail.stateRoot,targets));
  };
  for(const k of ['nonce','balance','codeHash','storageHash'])
    await proofCase('account '+k,a=>a[0][k]=changed(a[0][k]));
  await proofCase('truncated proof',a=>a[0].accountProof.pop());
  await proofCase('unrelated node',a=>a[0].accountProof.push('0xc0'));
  await proofCase('duplicated node',a=>a[0].accountProof.push(a[0].accountProof[0]));
  await proofCase('substituted path',a=>a[0].accountProof=a[1].accountProof);
  console.log(JSON.stringify({scope:'LOCAL_NUMBERED_ARCHIVES',tip,counters,stopped,unsupportedReads:7,
    inputBytesMatched:true,transactions:first.Verified.transactions,verifiedContracts:4,withheldComparison:true,
    endReport:first.Digest,earlierReport:independent.Digest,matchedHeights:[19,20,97,170],
    earlierAccountProofSupplied:false,transferEpochs:[pre.Epoch,post.Epoch],
    credit:record.totalCredit,stake:record.totalStaked,escrow:record.escrow,
    finalEscrow:first.Verified.escrow,finalWalletTokens:first.Verified.walletTokens,
    blocksSha256:sha(after),nodesSha256:sha(readFileSync(nodes)),refused:failed.length,changedInputs:failed,
    separateOperatorsProved:false,worldStateProved:false,signingEnabled:false},null,2));
}finally{
  for(const child of processes)child.kill('SIGTERM');
  rmSync(folder,{recursive:true,force:true});
}
