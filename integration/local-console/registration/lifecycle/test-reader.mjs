// Read-only replay checks. Start a disposable funded portal and pass its local
// web URL, or use the default port. This never sends transactions.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {Interface,ZeroHash,parseEther,toBeHex} from 'ethers';
import {createLocalRpc} from '../../local-rpc.mjs';
import {readSocial} from '../social-reader.mjs';
import {fundedAbi} from './runtime.mjs';

export async function testFundedReader(rpc,ledger){
  const abi=new Interface(fundedAbi);
  const trace=new Map();
  const key=(method,args)=>JSON.stringify([method,args]);
  const capture=async(method,args)=>{
    const result=await rpc(method,args);
    trace.set(key(method,args),result);
    return result;
  };
  const snapshot=await readSocial(capture,null,ledger);
  const pin={height:snapshot.height,hash:snapshot.head};
  assert.deepEqual(await readSocial(rpc,pin,ledger),snapshot);
  const {profiles,items,funded}=snapshot;
  const amount=field=>profiles.reduce((total,p)=>total+parseEther(p[field]),0n);
  assert.equal(amount('credit'),parseEther(funded.totalCredit));
  assert.equal(amount('stake'),parseEther(funded.totalStake));
  assert.ok(amount('credit')+amount('stake')<=parseEther(funded.vaultBalance));
  assert.ok(amount('stakingEarned')>=parseEther('5000'));
  const author=profiles.find(p=>p.name==='hunter01');
  const original=items.findLast(i=>i.post.kind==='post' && i.post.name===author.name);
  assert.equal(original.post.epoch,'1');
  assert.match(original.post.postId,/^0x[0-9a-f]{64}$/);
  assert.notEqual(original.post.postId,original.post.hash);
  assert.equal(original.post.credits[0].staker,'@reader01');
  assert.equal(original.post.credits[0].amount,'5000.0');
  for(const {post} of items.filter(i=>i.post.kind==='recaw')){
    const source=items.find(i=>i.post.hash===post.originalHash)?.post;
    assert.equal(source?.postId,post.postId);
    assert.equal(source.author,post.author);
    assert.equal(source.name,post.originalName);
  }
  // Replay inconsistent fixture responses in memory, keeping every network
  // request above read-only and the portal's actual snapshot intact.
  const replay=edit=>readSocial(async(method,args)=>{
    const k=key(method,args);
    assert.ok(trace.has(k),'Unexpected read during replay: '+method);
    return edit(method,args,trace.get(k));
  },null,ledger);
  const topic=abi.getEvent('Applied').topicHash;
  await assert.rejects(replay((method,args,result)=>
    method==='eth_getLogs' && args[0].topics[0]===topic?[]:result),/node omitted/);
  await assert.rejects(replay((method,args,result)=>
    method==='eth_getRawTransactionByHash' && args[0]===original.post.hash?ZeroHash:result),/Block entry mismatch/);
  for(const [field,reason] of [
    ['credit',/credit disagrees/],['stake',/stake disagrees/],
    ['directEarned',/directEarned disagrees/],['stakingEarned',/stakingEarned disagrees/],
    ['totalCredit',/vault reconciliation failed/],['totalStake',/vault reconciliation failed/],
    ['sequence',/count mismatch/],['memberCount',/count mismatch/],
    ...(funded.members.length?[['memberAt',/stake pool order mismatch/]]:[])
  ]){
    const selector=abi.getFunction(field).selector;
    await assert.rejects(replay((method,args,result)=>
      method==='eth_call' && args[0].to===funded.address && args[0].data.startsWith(selector)
        ? toBeHex(BigInt(result)^1n,32):result),reason);
  }
  console.log('PASS funded reader at',snapshot.height,'profiles',profiles.length,
    'entries',items.length,'stake',funded.totalStake,'liquid',funded.totalCredit,'vault',funded.vaultBalance);
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const origin=new URL(process.argv[2]??'http://127.0.0.1:34736');
  assert.equal(origin.protocol,'http:');
  assert.equal(origin.hostname,'127.0.0.1');
  const response=await fetch(new URL('/config',origin),{redirect:'error'});
  assert.ok(response.ok);
  const {endpoint,actions}=await response.json();
  assert.ok(actions?.funded,'Expected a --portal --funded instance');
  await testFundedReader(createLocalRpc(endpoint),actions.funded);
}
