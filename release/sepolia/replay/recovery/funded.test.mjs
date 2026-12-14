import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {word} from '../../observer/state.mjs';
import {bindFunded} from './funded.mjs';
const {Transaction,keccak256,encodeRlp,toBeHex,id}=
  createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');

test('no summary without successful selected receipt and signed transaction',async()=>{
  const execution={Block:1,Hash:id('tip'),ParentHash:id('parent'),ParentState:id('before'),
    StateRoot:id('after'),Transactions:1};
  await assert.rejects(bindFunded({execution,timestamp:1}),/successful replay receipt/);
  execution.Selected={blockHash:execution.Hash,blockNumber:'0x1',transactionIndex:'0x0',
    logs:[],status:'0x1',transactionHash:id('not supplied')};
  await assert.rejects(bindFunded({execution,timestamp:1}),/signed transaction bytes/);
});

// Test-only, tiny synthetic tries for the exact requested words. Anvil can
// store explicit zero leaves. Never substitute these roots in a real proof.
// The original transcripts also exercise strict rejection without alteration.
function trie(entries){
  const nodes=new Map();
  function build(rows){
    if(!rows.length)return '0x';
    let node;
    if(rows.length===1){
      const [path,value]=rows[0];
      node=['0x'+(path.length%2?'3':'20')+path,value];
    }else{
      let n=0;
      while(rows.every(([p])=>p[n]===rows[0][0][n]))n++;
      if(n){
        node=['0x'+(n%2?'1':'00')+rows[0][0].slice(0,n),
          build(rows.map(([p,v])=>[p.slice(n),v]))];
      }else{
        node=Array(17).fill('0x');
        for(let i=0;i<16;i++)node[i]=build(rows.filter(([p])=>p[0]===i.toString(16))
          .map(([p,v])=>[p.slice(1),v]));
      }
    }
    const rlp=encodeRlp(node),hash=keccak256(rlp);
    assert.ok(rlp.length>=66,'fixture assumes hashed children only');
    nodes.set(hash,{node,rlp});
    return hash;
  }
  const root=build([...entries].map(([k,v])=>[keccak256(k).slice(2),v]));
  function proof(key){
    let path=keccak256(key).slice(2),ref=root;
    const result=[];
    while(ref!=='0x'){
      const {node,rlp}=nodes.get(ref);
      result.push(rlp);
      if(node.length===17){
        ref=node[parseInt(path[0],16)];
        path=path.slice(1);
      }else{
        const ext=node[0].slice(node[0][2]==='1'?3:4);
        if(node[0][2]>='2'||!path.startsWith(ext))break;
        ref=node[1];
        path=path.slice(ext.length);
      }
    }
    return result;
  }
  return {root:root==='0x'?keccak256('0x80'):root,proof};
}
const integer=v=>BigInt(v)===0n?'0x':toBeHex(BigInt(v));
function syntheticRoot(reads,hash){
  const proofs=reads.filter(([k])=>{
    const [method,params]=JSON.parse(k);
    return method==='eth_getProof' && params[2].blockHash===hash;
  }).map(([,response])=>response);
  const accounts=new Map();
  for(const address of new Set(proofs.map(p=>p.address))){
    const related=proofs.filter(p=>p.address===address);
    const words=new Map();
    for(const p of related)for(const {key,value} of p.storageProof){
      if(BigInt(value)!==0n)words.set(word(key),encodeRlp(integer(value)));
    }
    const tree=trie(words);
    for(const p of related){
      p.storageHash=tree.root;
      accounts.set(address,encodeRlp([integer(p.nonce),integer(p.balance),tree.root,p.codeHash]));
      for(const entry of p.storageProof)entry.proof=tree.proof(word(entry.key));
    }
  }
  const state=trie(accounts);
  for(const p of proofs)p.accountProof=state.proof(p.address);
  return state.root;
}

const dir=process.env.CAW_RECOVERY_DATA;
const read=name=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
function fixture(op,synthetic=true){
  const {reads,record,index,distance}=read(op);
  const entries=method=>reads.filter(([k])=>JSON.parse(k)[0]===method).map(([,v])=>v);
  const [b,p]=entries('eth_getBlockByHash').slice(distance);
  const raw=entries('eth_getRawTransactionByHash')[index];
  const tx=Transaction.from(raw),receipts=entries('eth_getTransactionReceipt');
  const execution={Selected:receipts[index],Sender:{Address:tx.from,NonceBefore:tx.nonce,NonceAfter:tx.nonce+1},
    OtherEmitters:receipts.filter((_,i)=>i!==index).flatMap(rc=>rc.logs.map(log=>log.address)),
    Hash:b.hash,ParentHash:p.hash,Block:Number(b.number),Transactions:b.transactions.length,
    StateRoot:synthetic?syntheticRoot(reads,b.hash):b.stateRoot,
    ParentState:synthetic?syntheticRoot(reads,p.hash):p.stateRoot};
  const data=new Map(reads);
  const rpc=async(method,params)=>{
    assert.ok(['eth_call','eth_getProof','eth_getCode'].includes(method));
    const value=data.get(JSON.stringify([method,params]));
    assert.ok(value,'missing '+method);
    return value;
  };
  return {execution,raw,record,rpc,timestamp:Number(b.timestamp),digest:read('controls').saved[op]};
}
const options={skip:dir?false:'Set CAW_RECOVERY_DATA to the continuity exercise output'};
test('strict proofs reject an unmodified explicit-zero Anvil sample',options,async()=>{
  await assert.rejects(bindFunded({...fixture('move',false),localAnvil:true}),/proof rejected: STORAGE/);
});
test('signed local calls against synthetic canonical tries, without Geth or finality',options,async()=>{
  for(const op of ['register','deposit','stake','follow','like','recaw','unstake','withdraw','publish','move']){
    const sample=fixture(op);
    const result=await bindFunded(sample);
    assert.equal(result.op,op);
    assert.equal(result.txHash,read('controls').outputs[op]);
    assert.equal(result.signingEnabled,false);
    assert.equal(result.reports[0].name,'nightjar');
    if(['follow','like','recaw'].includes(op))assert.equal(result.reports[1].name,'evergreen');
    if(op==='publish')assert.equal(result.reports[0].transactionIndex,1);
    if(op==='move')assert.equal(result.reports[0].after.credit,38950n*10n**18n);
  }
});
test('reject mismatched replay, digest, logs, state and caller-controlled flags',options,async()=>{
  for(const [op,change,expected] of [
    ['move',x=>x.execution.Sender.Address=x.record.contracts.TestCaw.address,/gas payer/],
    ['move',x=>x.execution.Sender.NonceAfter++,/gas payer/],
    ['move',x=>x.execution.Selected.status='0x0',/successful replay/],
    ['move',x=>x.execution.OtherEmitters.push(x.record.contracts.FundedNames.address),/ambiguous/],
    ['move',x=>x.raw+='00',/signed transaction/],
    ['move',x=>x.digest=read('controls').saved.publish,/authorization/],
    ['register',x=>x.execution.Selected.logs[1].data=word(2),/Transfer/],
    ['deposit',x=>x.execution.Selected.logs[0].topics[2]=word(0),/Approval/],
    ['publish',x=>x.execution.Selected.logs[0].data='0x00',/Publish/],
    ['like',x=>x.execution.Selected.logs[2].data='0x00',/Applied/],
    ['follow',x=>x.execution.Selected.logs[0].topics[1]=word(0),/follow recipient/],
    ['withdraw',x=>x.timestamp++,/Outside authorization window/],
    ['stake',x=>x.execution.StateRoot=id('unrelated'),/proof rejected/]
  ]){
    const sample=fixture(op);
    if(op==='withdraw')sample.timestamp+=86400;
    change(sample);
    await assert.rejects(bindFunded(sample),expected,op);
  }
});
