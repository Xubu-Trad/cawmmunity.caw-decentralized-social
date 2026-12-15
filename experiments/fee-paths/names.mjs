import assert from 'node:assert/strict';
import {eth} from '../../release/sepolia/pilot/roots.mjs';
import {register} from './client.mjs';
import {quote,registration} from './compare.mjs';
const {id,ZeroAddress}=eth;
export async function names({actors,views,token,registry,mine}){
  const [person,other]=actors;
  const t=token.connect(person),reg=registry.connect(person),sink=await registry.SINK();
  assert.equal(sink,'0xdEAD000000000000000042069420694206942069');
  await mine(t.claim());
  async function state(){
    const rows=await Promise.all(views.map(async p=>{
      const asset=token.connect(p),r=registry.connect(p);
      return Promise.all([asset.totalSupply(),asset.balanceOf(person.address),
        asset.balanceOf(sink),asset.balanceOf(ZeroAddress),asset.allowance(person.address,r.target),
        asset.allowance(person.address,other.address),r.balanceOf(person.address)]);
    }));
    assert.deepEqual(rows[0],rows[1]);
    return rows[0];
  }
  async function denied(f,args,signature){
    const before=await state();
    await assert.rejects(f.staticCall(...args),e=>e.data?.slice(0,10)===id(signature).slice(0,10));
    await mine(f(...args,{gasLimit:2000000}),0);
    assert.deepEqual(await state(),before);
  }
  const short='a0b1cawe',price=quote(short);
  await mine(t.approve(other.address,price));
  await denied(t.transfer,[ZeroAddress,price],'ERC20InvalidReceiver(address)');
  await denied(token.connect(other).transferFrom,[person.address,ZeroAddress,price],'ERC20InvalidReceiver(address)');
  await mine(t.approve(other.address,0n));
  // The contract charges the exact price. A short allowance cannot buy
  // the name. A surplus belongs to the wallet until explicitly cleared.
  const extra='fullcost',extraPrice=quote(extra);
  await mine(t.approve(reg.target,extraPrice-1n));
  await denied(reg.register,[extra],'ERC20InsufficientAllowance(address,uint256,uint256)');
  assert.equal((await reg.lookup(extra))[1],ZeroAddress);
  await mine(t.approve(reg.target,extraPrice+1n));
  await mine(reg.register(extra));
  assert.equal(await t.allowance(person.address,reg.target),1n);
  await mine(t.approve(reg.target,0n));
  assert.equal(await t.allowance(person.address,reg.target),0n);
  const tiers=[];
  for(const length of [1,2,3,4,5,6,7,8,9,63,64,65]){
    const word=short.slice(0,length).padEnd(length,'z'),fee=quote(word),key=id(word);
    const clientLengthAllowed=register(word,fee);
    assert.equal(clientLengthAllowed,length<=64);
    const [quoted,owner]=await reg.lookup(word);
    assert.equal(quoted,fee);
    assert.equal(owner,ZeroAddress);
    await mine(t.approve(reg.target,fee));
    const [supply,cash,balance,zero,approved,unused,count]=await state();
    assert.equal(approved,fee);
    const logs=await mine(reg.register(word));
    assert.deepEqual(await state(),[supply,cash-fee,balance+fee,zero,0n,unused,count+1n]);
    for(const p of views){
      const copy=registry.connect(p);
      assert.deepEqual([...(await copy.authority(key))],[person.address,1n]);
      assert.equal(await copy.usernameOf(key),word);
    }
    const transfer=logs.filter(x=>eth.getAddress(x.address)===t.target).map(x=>t.interface.parseLog(x));
    assert.equal(transfer.length,1);
    assert.equal(transfer[0].name,'Transfer');
    assert.deepEqual([...transfer[0].args],[person.address,sink,fee]);
    tiers.push({length,quoted,debited:fee,sinkGain:fee,supplyChange:0n,clientLengthAllowed});
  }
  // Give the correct allowance for a duplicate to make the reason observable.
  await mine(t.approve(reg.target,price));
  await denied(reg.register,[short],'Unavailable()');
  const next=registry.connect(other),another=token.connect(other);
  await mine(another.claim());
  await mine(another.approve(reg.target,price));
  const cash=await another.balanceOf(other.address);
  await denied(next.register,[short],'Unavailable()');
  assert.equal((await reg.lookup(short))[1],person.address);
  assert.equal(await another.balanceOf(other.address),cash);
  assert.equal(await another.allowance(other.address,reg.target),price);
  await mine(another.approve(reg.target,0n));
  const invalid=['','A0b1cawe','а0b1cawe','a０b1cawe','a0b1cawe ','a0b1\u200dcawe','a0b1_caw','🪶'];
  for(const word of invalid){
    assert.throws(()=>quote(word));
    assert.equal(register(word,price),false);
    await denied(reg.register,[word],'InvalidName()');
  }
  await mine(t.approve(reg.target,0n));
  const [, ,received,zero]=await state();
  assert.equal(tiers.reduce((a,x)=>a+x.debited,extraPrice),received);
  assert.equal(zero,0n);
  return {sink,tiers,zeroRoutesRefused:2,duplicateRefused:true,otherOwnerRefused:true,
    insufficientAllowanceRefused:true,overapprovalRemaining:1n,overapprovalCleared:true,
    invalidRefused:invalid.map(x=>Array.from(x,c=>c.codePointAt(0))),comparison:registration(price)};
}
