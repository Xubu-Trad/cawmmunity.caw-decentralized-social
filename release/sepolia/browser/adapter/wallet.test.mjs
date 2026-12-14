import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {formatEther,Interface,parseEther,toQuantity} from 'ethers';
import {chain,connectWallet,grantCall,quoteGas} from './wallet.mjs';

const account='0x'+'11'.repeat(20),other='0x'+'22'.repeat(20);
const token='0x'+'33'.repeat(20),custody='0x'+'44'.repeat(20);
const record={contracts:{TestCaw:{address:token},FundedWallet:{address:custody}}};
const reviewed=JSON.parse(readFileSync(new URL('../../review/contracts.json',import.meta.url)));
const abi=new Interface(reviewed.contracts.TestCaw.abi);
const claim=grantCall(record,'claim');

// Strict EIP-1193 test double. No signing, blind transaction submission,
// implicit network creation or connected extension is needed for a quote.
function fixture(overrides={}){
  const events=new EventEmitter(),calls=[];
  const state={network:'0xaa36a7',accounts:[account],estimate:'0x5209',price:'0x3',
    balance:toQuantity(parseEther('1')),onRequest:()=>{},...overrides};
  events.request=async ({method,params})=>{
    calls.push({method,params:structuredClone(params)});
    await state.onRequest(method);
    switch(method){
      case 'eth_chainId':return state.network;
      case 'eth_requestAccounts':
      case 'eth_accounts':return [...state.accounts];
      case 'eth_estimateGas':return state.estimate;
      case 'eth_gasPrice':return state.price;
      case 'eth_getBalance':return state.balance;
      case 'wallet_switchEthereumChain':
        assert.deepEqual(params,[{chainId:'0xaa36a7'}]);
        state.network=params[0].chainId;
        events.emit('chainChanged',state.network);
        return null;
      default:throw Error('Unexpected method '+method);
    }
  };
  let resets=0;
  const wallet=connectWallet(events,()=>{resets++;});
  return {events,state,calls,wallet,methods:()=>calls.map(x=>x.method),resets:()=>resets};
}

test('connect checks Sepolia before any account permission, switch or write',async()=>{
  assert.equal(chain,'0xaa36a7');
  for(const network of ['0x1','0x539','0x0aa36a7',11155111]){
    const {wallet,methods}=fixture({network});
    await assert.rejects(wallet.connect(),/Sepolia/);
    assert.deepEqual(methods(),['eth_chainId']);
    wallet.close();
  }
});

test('explicit switch targets only Sepolia and requires a fresh connection',async()=>{
  const {wallet,methods}=fixture();
  const first=await wallet.connect();
  await wallet.switchNetwork();
  await assert.rejects(wallet.check(first),/Reconnect/);
  const next=await wallet.connect();
  assert.ok(next.revision>first.revision);
  assert.equal(next.account,account);
  assert.equal(next.balance,parseEther('1'));
  assert.equal(Object.isFrozen(next),true);
  assert.equal(methods().filter(m=>m==='wallet_switchEthereumChain').length,1);
  wallet.close();
});

test('declining account access leaves no reusable ticket',async()=>{
  const {wallet,calls,methods,state}=fixture();
  const old=await wallet.connect();
  calls.length=0;
  const denied=Object.assign(Error('Declined'),{code:4001});
  state.onRequest=m=>{if(m==='eth_requestAccounts')throw denied;};
  await assert.rejects(wallet.connect(),err=>err===denied);
  await assert.rejects(quoteGas(wallet,old,claim),/Reconnect/);
  assert.deepEqual(methods(),['eth_chainId','eth_requestAccounts']);
  wallet.close();
});

test('empty account lists and providers without lifecycle events are refused',async()=>{
  assert.throws(()=>connectWallet({request(){}}),/provider/);
  const {wallet,methods}=fixture({accounts:[]});
  await assert.rejects(wallet.connect(),/No selected wallet/);
  assert.deepEqual(methods(),['eth_chainId','eth_requestAccounts']);
  wallet.close();
});

for(const event of ['accountsChanged','chainChanged','disconnect']){
  test(event+' invalidates a quote and allows a new selection',async()=>{
    const {wallet,state,events,resets,methods}=fixture();
    const first=await wallet.connect();
    const count=resets();
    events.emit(event);
    assert.equal(resets(),count+1);
    await assert.rejects(quoteGas(wallet,first,claim),/Reconnect/);
    assert.ok(!methods().includes('eth_estimateGas'));
    state.accounts=[other];
    const next=await wallet.connect();
    await wallet.check(next);
    await assert.rejects(wallet.check(first),/Reconnect/);
    assert.equal(next.account,other);
    wallet.close();
    assert.equal(events.listenerCount(event),0);
    await assert.rejects(wallet.check(next),/Reconnect/);
    await assert.rejects(wallet.connect(),/Disconnected/);
  });
}

test('connection stops if the selected wallet changes during balance lookup',async()=>{
  const {wallet,state,events}=fixture();
  state.onRequest=method=>{if(method==='eth_getBalance')events.emit('accountsChanged',[other]);};
  await assert.rejects(wallet.connect(),/changed/i);
  wallet.close();
});

test('unannounced account and network changes stop before gas estimation',async()=>{
  const {wallet,state,methods}=fixture();
  const ticket=await wallet.connect();
  state.accounts=[other];
  await assert.rejects(quoteGas(wallet,ticket,claim),/changed/i);
  state.accounts=[account];
  state.network='0x1';
  await assert.rejects(quoteGas(wallet,ticket,claim),/Sepolia/);
  assert.ok(!methods().includes('eth_estimateGas'));
  wallet.close();
});

test('a change during estimation invalidates the completed quote',async()=>{
  const {wallet,state,events}=fixture();
  const ticket=await wallet.connect();
  state.onRequest=method=>{if(method==='eth_gasPrice')events.emit('chainChanged','0x1');};
  await assert.rejects(quoteGas(wallet,ticket,claim),/Reconnect/);
  wallet.close();
});

test('claim and funding match the reviewed token ABI with no native value',()=>{
  assert.equal(claim.data,abi.encodeFunctionData('claim',[]));
  assert.equal(claim.to,token);
  assert.equal(claim.value,'0x0');
  for(const value of ['0.000000000000000001','740.052','2000000000000']){
    const funding=grantCall(record,'fund',value);
    assert.equal(funding.to,token);
    assert.equal(funding.value,'0x0');
    assert.equal(funding.data,abi.encodeFunctionData('transfer',[custody,parseEther(value)]));
    assert.ok(funding.label.includes(custody));
    assert.ok(funding.label.includes(formatEther(parseEther(value))));
  }
  for(const amount of ['0','-1','0.0000000000000000001','2000000000000.000000000000000001','1e9',1,null]){
    assert.throws(()=>grantCall(record,'fund',amount));
  }
  assert.throws(()=>grantCall(record,'approve','100'));
});

test('gas estimate rounds up 20%, stays frozen and checks exact balance',async()=>{
  const {wallet,calls,state}=fixture();
  const ticket=await wallet.connect();
  const gas=25202n,price=3n;
  const tx={from:account,to:token,data:claim.data,value:'0x0',chainId:'0xaa36a7'};
  state.balance=toQuantity(gas*price);
  const quote=await quoteGas(wallet,ticket,claim);
  assert.deepEqual(calls.find(c=>c.method==='eth_estimateGas').params,[tx]);
  assert.deepEqual(quote.tx,{...tx,gas:toQuantity(gas),gasPrice:toQuantity(price)});
  assert.ok(Object.isFrozen(quote)&&Object.isFrozen(quote.tx));
  assert.ok(quote.label.includes(formatEther(gas*price)));
  state.balance=toQuantity(gas*price-1n);
  await assert.rejects(quoteGas(wallet,ticket,claim),/Insufficient/);
  wallet.close();
});

test('gas ceiling applies after margin, malformed or empty quotes are refused',async()=>{
  const {wallet,state}=fixture();
  const ticket=await wallet.connect();
  state.estimate=toQuantity(13981013);
  assert.equal((await quoteGas(wallet,ticket,claim)).tx.gas,toQuantity(16777216));
  for(const estimate of [toQuantity(13981014),'0x0','0x01','0x','0x'+ '1'.repeat(65),'21000',null]){
    state.estimate=estimate;
    await assert.rejects(quoteGas(wallet,ticket,claim),/bounds|quantity/);
  }
  state.estimate='0x5208';
  state.price='0x0';
  await assert.rejects(quoteGas(wallet,ticket,claim),/bounds/);
  wallet.close();
});
