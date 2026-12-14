import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {getBytes,hexlify,id,keccak256,toBeHex} from 'ethers';
import {buildIntent,packIntent} from './intent.mjs';
import {createRelay} from './relay.mjs';
import {openRelayJournal} from './journal.mjs';

const keys=generateKeyPairSync('ml-dsa-65');
const publicKey=hexlify(keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952));
const from=toBeHex(7,20);
const roles=['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
const record={chainId:11155111,keyHash:keccak256(publicKey),deploymentDomain:id('test-only'),
  contracts:Object.fromEntries(roles.map((role,i)=>[role,{address:toBeHex(i+1,20)}]))};
const policy={record,from};
const request={op:'register',name:'nightjar',fee:'1000000000000000000000000',nonce:'0',start:'1',end:'99'};
const {digest}=buildIntent(record,request);
const signature=hexlify(sign(null,getBytes(digest),keys.privateKey));
const packet={request,signature,publicKey};
const {data,to}=packIntent(record,request,publicKey,signature);
const entry={nonce:'0',callHash:keccak256(data),state:'submitting',hash:null};
const hash=id('submitted');
const block={hash:id('head'),number:'0x1',timestamp:'0x2',transactions:[hash]};
const inclusion={blockHash:block.hash,blockNumber:block.number,transactionIndex:'0x0'};
const config={...policy,checkDeployment:async()=>true,send:async()=>hash,
  async rpc(method,args){
    switch(method){
      case 'eth_chainId':return '0xaa36a7';
      case 'eth_call':return args[0].data===data?'0x':toBeHex(0,32);
      case 'eth_getTransactionByHash':return {from,to,value:'0x0',hash,input:data,chainId:'0xaa36a7',...inclusion};
      case 'eth_getTransactionReceipt':return {transactionHash:hash,status:'0x1',...inclusion};
      case 'eth_getBlockByNumber':return block;
      default:throw Error('Unexpected RPC');
    }
  }};
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-test-journal-'));
  const file=join(dir,'relay.sqlite');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return file;
}

test('exclusive journal binds gas payer, chain, wallet, public key and domain',t=>{
  const file=setup(t);
  const journal=openRelayJournal(file,policy);
  try{
    assert.throws(()=>openRelayJournal(file,policy),/locked/);
    assert.throws(()=>createRelay({...config,from:toBeHex(8,20),journal}),/scope/);
  }finally{journal.close();}
  for(const changed of [
    {...policy,from:toBeHex(8,20)},
    ...[{chainId:1},{deploymentDomain:id('other')},{keyHash:id('other')},
      {contracts:{...record.contracts,FundedWallet:{address:toBeHex(8,20)}}}].map(p=>({from,record:{...record,...p}}))
  ])assert.throws(()=>openRelayJournal(file,changed),/scope/);
  openRelayJournal(file,policy).close();
});

test('same-nonce insert is atomic and only an observed revert releases it',t=>{
  const file=setup(t);
  const journal=openRelayJournal(file,policy);
  try{
    journal.reserve(digest,entry);
    assert.throws(()=>journal.reserve(id('alternative'),entry),/reserved/);
    assert.throws(()=>journal.reserve(digest,{...entry,nonce:'1'}),/reserved/);
    journal.set(digest,{...entry,state:'submitted',hash});
    assert.throws(()=>journal.set(digest,{...entry,state:'reverted',hash:id('unrelated')}),/Unmatched/);
    journal.set(digest,{...entry,state:'reverted',hash});
    journal.reserve(id('alternative'),entry);
    assert.equal(journal.get(id('alternative')).state,'submitting');
  }finally{journal.close();}
});

test('a replacement process sees an unresolved send and can reconcile without another signature',async t=>{
  const file=setup(t);
  const child=spawnSync(process.execPath,['--input-type=module','-e',`
    import {openRelayJournal} from ${JSON.stringify(new URL('./journal.mjs',import.meta.url).href)};
    const journal=openRelayJournal(${JSON.stringify(file)},${JSON.stringify(policy)});
    journal.reserve(${JSON.stringify(digest)},${JSON.stringify(entry)});
    process.exit(77);
  `],{timeout:10000});
  assert.equal(child.status,77,child.stderr?.toString());
  const journal=openRelayJournal(file,policy);
  let sends=0;
  try{
    const relay=createRelay({...config,journal,send:async()=>{sends++;return hash;}});
    assert.equal((await relay.status(digest)).state,'ambiguous');
    await assert.rejects(relay.submit(packet),/unresolved/);
    assert.throws(()=>journal.reserve(id('competing'),entry),/reserved/);
    await assert.rejects(relay.reconcile(digest,id('different transaction')),/unverified/);
    assert.equal((await relay.reconcile(digest,hash)).state,'mined');
    assert.equal(sends,0);
  }finally{journal.close();}
  const next=openRelayJournal(file,policy);
  try{assert.equal(next.get(digest).hash,hash);}finally{next.close();}
});

test('a block mined between RPC reads is confirmed on the next poll',async t=>{
  const journal=openRelayJournal(setup(t),policy);
  let mined=false;
  try{
    const relay=createRelay({...config,journal,async rpc(method,args){
      if(method==='eth_getTransactionReceipt' && !mined)return null;
      const value=await config.rpc(method,args);
      if(method==='eth_getTransactionByHash' && !mined){
        mined=true;
        return {...value,blockHash:null,blockNumber:null,transactionIndex:null};
      }
      return value;
    }});
    await relay.submit(packet);
    assert.equal((await relay.status(digest)).state,'submitted');
    assert.equal((await relay.status(digest)).state,'mined');
  }finally{journal.close();}
});

test('replacement reads known transaction and does not retain signature, key or request',async t=>{
  const file=setup(t);
  let sends=0;
  for(let i=0;i<2;i++){
    const journal=openRelayJournal(file,policy);
    try{
      const relay=createRelay({...config,journal,send:async()=>{sends++;return hash;}});
      assert.deepEqual(await relay.submit(packet),{id:digest,hash});
      assert.equal((await relay.status(digest)).state,'mined');
      assert.equal(sends,1);
    }finally{journal.close();}
  }
  const bytes=readFileSync(file);
  for(const value of [signature,publicKey,data,request.name])assert.ok(!bytes.includes(value));
});
