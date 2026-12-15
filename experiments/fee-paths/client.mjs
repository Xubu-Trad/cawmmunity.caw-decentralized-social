// Exercise the actual pure browser encoder. The four role addresses here
// identify a fixture only. No account discovery, keys or signing.
import assert from 'node:assert/strict';
import {buildIntent} from '../../release/sepolia/browser/adapter/intent.mjs';
import {eth} from '../../release/sepolia/pilot/roots.mjs';
import {charges} from './compare.mjs';
const {id,formatEther}=eth;
const roles=['FundedWallet','CawUsernameRegistration','FundedNames','TestCaw'];
const record={
  chainId:11155111,deploymentDomain:id('fee paths model'),keyHash:id('placeholder'),
  contracts:Object.fromEntries(roles.map((role,i)=>[role,{address:'0x'+String(i+1).repeat(40)}]))
};
const encode=fields=>buildIntent(record,{nonce:'0',start:'10',end:'610',...fields});
const show=n=>formatEther(n).replace(/\.0$/,'')+' tCAW';
export function register(name,fee){
  const attempt=amount=>encode({name,op:'register',fee:String(amount)});
  if(!/^[a-z0-9]{1,64}$/.test(name)){
    assert.throws(()=>attempt(fee),/invalid username/);
    return false;
  }
  const review=attempt(fee);
  assert.equal(review.summary[1],'Pay '+show(fee)+' from the funded wallet to the registration sink.');
  for(const delta of [-1n,1n])assert.throws(()=>attempt(fee+delta),/registration price mismatch/);
  return true;
}
export function social(op,name,detail){
  const {gross,direct,pool}=charges[op];
  const attempt=amount=>encode({name,op,epoch:'1',amount:String(amount),...detail});
  const review=attempt(gross);
  assert.equal(review.summary[2],'Spend '+show(gross)+' from available credit.');
  assert.equal(review.summary[3],(direct>0n?show(direct)+' to the recipient name · ':'')+
    show(pool)+' to eligible stakers');
  if(op==='publish')assert.equal(review.summary[4],'Public post '+JSON.stringify(detail.body));
  for(const delta of [-1n,1n])assert.throws(()=>attempt(gross+delta),/social price mismatch/);
  return review.digest;
}
export function rejectText(name,body){
  assert.throws(()=>social('publish',name,{body}),/Unicode scalars/);
}
