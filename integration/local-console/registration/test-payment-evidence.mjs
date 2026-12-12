import assert from 'node:assert/strict';
import {Interface,id,parseEther} from 'ethers';
import {verifyPayment} from './payment-evidence.mjs';

const [token,sender,target,author,one,two] = '123456'.split('').map(d=>'0x'+d.repeat(40));
function log(address,signature,...args) {
  const abi=new Interface(['event '+signature]);
  return {address,...abi.encodeEventLog(abi.fragments[0],args)};
}
const units=n=>parseEther(String(n));
const transfer=(from,to,n)=>log(token,'Transfer(address indexed,address indexed,uint256)',from,to,units(n));
const allow=(spender,n)=>log(token,'Approval(address indexed,address indexed,uint256)',sender,spender,units(n));
function verify(kind,amount,logs,approval=false) {
  return verifyPayment(logs,token,{kind,sender,target,amount:String(units(amount)),approval,recipient:author});
}
function test(kind,n,logs,approval=false) {
  assert.match(verify(kind,n,logs,approval),/verified/);
  for (const altered of [
    logs.slice(1), logs.slice(0,-1), [...logs,transfer(sender,one,1)],
    [{...logs[0],address:two},...logs.slice(1)]
  ]) assert.throws(()=>verify(kind,n,altered,approval));
  assert.throws(()=>verify(kind,n+1,logs,approval));
}

test('register',1000000,[allow(target,1000000)],true);
assert.throws(()=>verify('register',1000000,[allow(author,1000000)],true));
test('register',1000000,[transfer(sender,target,1000000)]);
assert.throws(()=>verify('register',1000000,[transfer(sender,author,1000000)]));
test('deposit',900,[allow(target,900)],true);
for (const [kind,name,from,to] of [
  ['deposit','Deposited',sender,target],['withdraw','Withdrawn',target,sender]
]) {
  const evidence=log(target,name+'(uint256 indexed,address indexed,uint256,uint256,uint256)',1,sender,units(900),0,2);
  test(kind,900,[transfer(from,to,900),evidence]);
  assert.throws(()=>verify(kind,900,[transfer(to,from,900),evidence]));
}
test('post',5000,[
  transfer(sender,target,5000),allow(target,0),transfer(target,one,5000),
  log(target,'StakerPaid(address indexed,uint256,uint256)',one,4,units(5000)),
  log(target,'PoolSettled(uint256,uint256)',4,1),
  log(target,'Published(uint256 indexed,address indexed,string,string,uint256)',1,sender,'alice','hello',units(5000))
]);
for (const [kind,name,fee,direct] of [
  ['like','Liked',2000,1600],['recaw','ReCAWed',4000,2000],['follow','Followed',30000,24000]
]) {
  const share=(fee-direct)/4;
  const credit=(a,w)=>log(target,'Credit(address indexed,uint256,uint256)',a,w,units(w*share));
  const events=[transfer(sender,author,direct),transfer(sender,one,share),credit(one,1),
    transfer(sender,two,3*share),credit(two,3),kind==='follow'
      ? log(target,'Followed(string,string,address indexed,address indexed,uint256)','alice','bob',sender,author,4)
      : log(target,name+'(bytes32 indexed,address indexed,address indexed,string,uint256)',id('p'),sender,author,'alice',4)];
  test(kind,fee,events);
  assert.throws(()=>verifyPayment(events,token,{kind,sender,target,amount:String(units(fee)),recipient:two}));
  assert.throws(()=>verify(kind,fee,[transfer(sender,two,direct),...events.slice(1)]));
  assert.throws(()=>verify(kind,fee,[events[0],transfer(sender,two,share),...events.slice(2)]));
}
console.log('Payment evidence passed for all seven operations and exact approvals.');
