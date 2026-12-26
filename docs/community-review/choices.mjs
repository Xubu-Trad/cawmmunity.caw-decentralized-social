// Counterfactual comparisons only. No provider, token, signer or operator.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const fees=new Map([
  ['post',[5000n,0n]],['like',[2000n,1600n]],['reCAW',[4000n,2000n]],['follow',[30000n,24000n]]
]);
export function terms(action,allocation){
  assert(fees.has(action)&&['appendix','direct'].includes(allocation));
  const [charge,recommended]=fees.get(action);
  const direct=allocation==='direct'&&['like','reCAW'].includes(action)?charge:recommended;
  return {action,allocation,charge:String(charge),direct:String(direct),pool:String(charge-direct)};
}

// Two eligible candidate leaves only. ID 1 pays. ID 2 belongs to that same
// holder and ID 3 to someone else. No claim this models arbitrary stake trees.
export function distribute(fee,otherOfPayer,unrelated,policy,carry=0n){
  assert([fee,otherOfPayer,unrelated,carry].every(x=>typeof x==='bigint'&&x>=0n));
  assert(['floor-by-name','carry-by-owner','carry-by-name'].includes(policy));
  const floor=policy==='floor-by-name';
  const left=policy==='carry-by-owner'?0n:otherOfPayer,right=unrelated;
  const total=left+right;
  if(!total||!left||!right||floor)assert.equal(carry,0n);
  if(!total)return {settled:false,charged:'0',id2:'0',id3:'0',unassigned:'0',nextNumerator:'0'};
  assert(carry<total);
  const a=(fee*left+carry)/total;
  const b=floor?fee*right/total:fee-a;
  const remainder=floor?0n:(fee*left+carry)%total;
  assert(a+b<=fee);
  return {settled:true,charged:String(fee),id2:String(a),id3:String(b),
    unassigned:String(fee-a-b),nextNumerator:String(remainder)};
}
export function characters(text){
  assert(typeof text==='string'&&text.isWellFormed()&&text.length<=10000);
  const count=Array.from(text).length;
  return {scalars:count,utf8Bytes:Buffer.byteLength(text),afterNFC:Array.from(text.normalize('NFC')).length,
    graphemes:Array.from(new Intl.Segmenter('en',{granularity:'grapheme'}).segment(text)).length,
    scalarLengthOnly:count>=1&&count<=420};
}

export function examples(){
  const cost=5000n*10n**18n;
  const a=distribute(cost,1n,2n,'carry-by-name');
  const b=distribute(cost,1n,2n,'carry-by-name',BigInt(a.nextNumerator));
  const c=distribute(cost,1n,2n,'carry-by-name',BigInt(b.nextNumerator));
  return {scope:'HYPOTHETICAL_READINGS_ONLY',wholeUnits:[...fees.keys()].flatMap(action=>
    (['like','reCAW'].includes(action)?['appendix','direct']:['appendix']).map(x=>terms(action,x))),
    postInBaseUnits:{
      floorByName:distribute(cost,1n,2n,'floor-by-name'),
      carryByNameAtStableWeights:[a,b,c],
      excludePayerAcrossNames:distribute(cost,1n,2n,'carry-by-owner'),
      noOtherHolder:distribute(cost,1n,0n,'carry-by-owner')},
    rawText:{precomposed:characters('\u00e9'.repeat(420)),combining:characters('e\u0301'.repeat(420)),
      joined:characters('\u{1f469}\u200d\u{1f4bb}'.repeat(141)),astral:characters('\u{1f319}'.repeat(420)),
      windowsLineBreak:characters('a'.repeat(419)+'\r\n')},
    ruleAdopted:false,approvalEnabled:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(examples(),null,2));
