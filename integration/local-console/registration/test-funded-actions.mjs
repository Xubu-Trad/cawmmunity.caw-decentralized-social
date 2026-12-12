import assert from 'node:assert/strict';
import {Interface,id,parseEther,ZeroHash} from 'ethers';
import {fundedAbi,fundedAddress as ledger} from './lifecycle/runtime.mjs';
import {verifyFundedPayment} from './funded-actions.mjs';
import {minedReceipt} from './mined-receipt.mjs';
import {checkUpgradeOpcodes} from './runtime-authority.mjs';

// Exact compiler-emitted tree[0] word. The seven legacy profiles never
// accept data here. The funded profile requires the complete constant.
const word='ec8156718a8372b1db44bb411437d0870f3e3790d4a08526d024ce1b0b668f6b';
const cbor='a26161006162000007';
checkUpgradeOpcodes('registry','0x60f4fe'+cbor);
checkUpgradeOpcodes('ledger','0x60f4fe'+word+cbor);
assert.throws(()=>checkUpgradeOpcodes('registry','0x00fe'+word+cbor),/boundary/);
for(const bad of ['0x','0x00fe'+cbor,'0x00fe00'+word+cbor,'0x00fe'+word.slice(2)+cbor,
  '0x00feff'+word.slice(2)+cbor,'0x0000'+word+cbor,'0x00fe'+word+'a1'+cbor.slice(2),
  '0x00fe'+word+cbor.slice(0,-4)+'ffff'])
  assert.throws(()=>checkUpgradeOpcodes('ledger',bad),/boundary/);
assert.throws(()=>checkUpgradeOpcodes('ledger','0xf4fe'+word+cbor),/DELEGATECALL/);

const sender='0x'+'11'.repeat(20),token='0x'+'22'.repeat(20);
const config={token,actions:{funded:ledger}};
const abi=new Interface([...fundedAbi,
  'event Transfer(address indexed from,address indexed to,uint256 amount)',
  'event Approval(address indexed owner,address indexed spender,uint256 amount)',
  'function approve(address,uint256)']);
const name='evergreen',payee='nightowl',account=id(name),post=id('original post');
const op=['deposit','withdraw','stake','unstake','post','like','recaw','follow'];
const event=(label,args,address=ledger)=>({address,...abi.encodeEventLog(abi.getEvent(label),args)});
const paid=(to,n,staking)=>event('Paid',[id(to),parseEther(n),staking]);
const pool=(n,weight='100')=>event('PoolReward',[parseEther(n),parseEther(weight)]);

function fixture(kind,amount,logs=[],{reference=ZeroHash,targetEpoch=0,body='',approval=false}={}){
  const i=op.indexOf(kind),value=parseEther(amount);
  const payment={kind,name,sender,target:ledger,amount:String(value),approval,epoch:'2',
    reference,targetEpoch:String(targetEpoch),payee};
  const data=approval?abi.encodeFunctionData('approve',[ledger,value]):
    abi.encodeFunctionData('execute',[[i,account,2,value,reference,targetEpoch,body]]);
  const record={sender,payment,to:approval?token:ledger,data,approval};
  const receipt=approval?logs:[...logs,event('Applied',[account,2,i,value,reference,targetEpoch])];
  const verify=(events=receipt,changes={})=>verifyFundedPayment(events,config,{...record,...changes});
  assert.match(verify(),/verified/);
  assert.throws(()=>verify(receipt.slice(0,-1)));
  assert.throws(()=>verify(receipt,{sender:token}));
  assert.throws(()=>verify(receipt,{payment:{...payment,amount:String(value+1n)}}));
  assert.throws(()=>verify([{...receipt[0],removed:true},...receipt.slice(1)]));
  if(!approval)assert.throws(()=>verify(receipt,{payment:{...payment,epoch:'1'}}));
  return {verify,receipt,payment};
}
const value=parseEther('80000');
fixture('deposit','80000',[event('Approval',[sender,ledger,value],token)],{approval:true});
const deposit=fixture('deposit','80000',[event('Transfer',[sender,ledger,value],token)]);
assert.throws(()=>deposit.verify([event('Transfer',[ledger,sender,value],token),deposit.receipt[1]]));
fixture('withdraw','80000',[event('Transfer',[ledger,sender,value],token)]);
fixture('stake','100');
fixture('unstake','100');
const publish=fixture('post','5000',[event('Publish',[post,account,sender,2,'hello']),pool('5000')],{body:'hello'});
assert.throws(()=>publish.verify([event('Publish',[post,account,token,2,'hello']),...publish.receipt.slice(1)]));
const owned=[account,id('secondname')].sort().map(x=>String(BigInt(x)));
const data=abi.encodeFunctionData('executeWithNames',[[4,account,2,parseEther('5000'),ZeroHash,0,'hello'],owned]);
assert.match(publish.verify(publish.receipt,{data,payment:{...publish.payment,owned}}),/verified/);
assert.throws(()=>publish.verify(publish.receipt,{data,payment:{...publish.payment,owned:owned.toReversed()}}));
for(const [kind,cost,direct,rewards] of [['like','2000','1600','400'],['recaw','4000','2000','2000'],['follow','30000','24000','6000']]){
  const {verify,receipt,payment}=fixture(kind,cost,[paid(payee,direct,false),pool(rewards)],
    {reference:kind==='follow'?id(payee):post,targetEpoch:3});
  assert.throws(()=>verify(receipt,{payment:{...payment,targetEpoch:'4'}}));
  assert.throws(()=>verify([paid('othername',direct,false),...receipt.slice(1)]));
  assert.throws(()=>verify([receipt[0],paid(name,rewards,true),receipt[2]]));
  assert.throws(()=>verify([receipt[0],pool('1'),receipt[2]]));
  assert.throws(()=>verify([receipt[0],pool(rewards,'0'),receipt[2]]));
}
const hash=id('receipt'),mined={hash,status:1};
let calls=0;
assert.equal(await minedReceipt({getTransactionReceipt:async h=>{
  assert.equal(h,hash);
  return ++calls===1?null:mined;
}},hash,3000),mined);
assert.equal(calls,2);
assert.equal(await minedReceipt({getTransactionReceipt:async()=>mined},hash),mined);
await assert.rejects(minedReceipt({getTransactionReceipt:async()=>mined},post),/hash mismatch/);
await assert.rejects(minedReceipt({getTransactionReceipt:()=>new Promise(()=>{})},hash,25),{code:'TIMEOUT'});
console.log('Funded receipts, approval, eight account actions and bounded receipt checks passed.');
