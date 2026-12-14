// Offline predictions from the pinned manifesto. No contract, browser,
// deployment records, proof code or third-party packages drive the math.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const U = 10n ** 18n;
const raw = n => BigInt(n) * U;
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const lines = read('../../../../sources/primary/manifesto-pinned.md').split(/\r?\n/);
export const prices = lines.slice(127,135).map(line =>
  raw(line.match(/BURN\s+([0-9,]+)/)[1].replaceAll(',','')));
export const charges = Object.fromEntries(
  [['follow',137],['publish',138],['like',139],['recaw',140]].map(([op,line]) => {
    const [,split,cost] = lines[line-1].match(/\(paid ([\d/]+) [^)]+\) (\d+) /);
    const [a,b] = split.includes('/') ? split.split('/').map(BigInt) : [0n,BigInt(split)];
    assert.equal(a+b,100n);
    const gross = raw(cost);
    return [op,{gross,direct:gross*a/100n,pool:gross*b/100n}];
  })
);

export function quote(name){
  assert.ok(typeof name==='string' && /^[a-z0-9]+$/.test(name),'invalid name');
  return prices[Math.min(name.length,8)-1];
}

// A branch, not a flat allocation across all leaves. The carry is a
// numerator residue, not a second balance. Changed weights discard it.
export function split(amount,left,right,prior){
  assert.ok([amount,left,right].every(x => typeof x==='bigint' && x>=0n));
  const weight = left+right;
  assert.ok(weight>0n,'no eligible stake');
  const carry = prior?.left===left && prior.right===right ? prior.carry : 0n;
  assert.ok(carry>=0n && carry<weight);
  const scaled = amount*left + carry;
  const first = scaled/weight;
  return {shares:[first,amount-first],next:{left,right,carry:scaled%weight}};
}

// Deliberately simple eager ledger for isolated fixtures with exact shares.
// Refuse inexact divisions instead of silently choosing the tree's dust order.
export function model(){
  const names = new Map(), used = new Set(), withdrawals = new Map();
  let vault=0n;
  function check(){
    let liabilities=0n;
    for(const a of names.values()){
      assert.ok(a.credit>=0n && a.stake>=0n);
      liabilities+=a.credit+a.stake;
    }
    assert.equal(vault,liabilities,'backing including locked stake');
  }
  function account(key){
    assert.ok(names.has(key),'missing name');
    return names.get(key);
  }
  function fund(key,owner,deposit,stake){
    assert.ok(!names.has(key) && deposit>=stake && stake>=0n && deposit>0n);
    names.set(key,{owner,epoch:1,credit:deposit-stake,stake,direct:0n,rewards:0n});
    vault+=deposit;
    check();
  }
  function authorized(key,who,epoch){
    const a=account(key);
    assert.ok(a.owner===who && a.epoch===epoch,'owner or epoch');
    return a;
  }
  function pay(op,key,who,epoch,target,targetEpoch,post){
    const payer=authorized(key,who,epoch);
    const fee=charges[op];
    assert.ok(fee && payer.credit>=fee.gross,'credit');
    let recipient,relation;
    if(op!=='publish'){
      recipient=account(target);
      assert.ok(recipient.owner!==who && recipient.epoch===targetEpoch,'target owner or epoch');
      assert.ok(op==='follow' || post,'post required');
      relation=JSON.stringify([key,op,op==='follow'?target:post]);
      assert.ok(!used.has(relation),'duplicate');
    }
    const eligible=[...names.values()].filter(a=>a.owner!==who && a.stake>0n);
    const weight=eligible.reduce((n,a)=>n+a.stake,0n);
    assert.ok(weight>0n,'no eligible stake');
    const shares=eligible.map(a=>{
      assert.ok(fee.pool*a.stake%weight===0n,'requires tree replay');
      return fee.pool*a.stake/weight;
    });
    payer.credit-=fee.gross;
    if(recipient){
      used.add(relation);
      recipient.credit+=fee.direct;
      recipient.direct+=fee.direct;
    }
    eligible.forEach((a,i)=>{a.credit+=shares[i]; a.rewards+=shares[i];});
    check();
  }
  function handoff(key,who,epoch,newOwner){
    const a=authorized(key,who,epoch);
    assert.notEqual(a.owner,newOwner);
    a.owner=newOwner;
    a.epoch++;
    check();
  }
  function unstake(key,who,epoch){
    const a=authorized(key,who,epoch);
    assert.ok(a.stake>0n);
    a.credit+=a.stake;
    a.stake=0n;
    check();
  }
  function exit(key,who,epoch){
    const a=authorized(key,who,epoch);
    assert.ok(a.credit>0n);
    withdrawals.set(who,(withdrawals.get(who)??0n)+a.credit);
    vault-=a.credit;
    a.credit=0n;
    check();
  }
  return {fund,pay,handoff,unstake,exit,read:key=>({...account(key)}),
    received:who=>withdrawals.get(who)??0n,total:()=>vault};
}

export function predictions(){
  const m=model(), rows=[];
  const snapshot=label=>{
    const [a,b,c]=['a','b','c'].map(m.read);
    rows.push([label,a.credit,b.credit,c.credit,a.stake+b.stake+c.stake,m.total()]);
  };
  for(const k of ['a','b','c'])m.fund(k,k,raw(80000),raw(100));
  snapshot('Deposit and stake');
  for(const k of ['a','b','c'])m.pay('publish',k,k,1);
  snapshot('Three posts');
  m.pay('follow','a','a',1,'b',1);
  snapshot('A follows B');
  m.pay('like','a','a',1,'b',1,'postB');
  snapshot("A likes B's post");
  m.pay('recaw','a','a',1,'b',1,'postB');
  snapshot("A reCAWs B's post");
  m.handoff('b','b',1,'c');
  snapshot('B transfers to C');
  m.pay('publish','a','a',1);
  snapshot('A posts again');
  m.unstake('b','c',2);
  snapshot('C unstakes B');
  m.exit('b','c',2);
  snapshot('C withdraws B');
  const {direct,rewards}=m.read('b');
  return {rows,direct,rewards,received:m.received('c')};
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log(JSON.stringify({scope:'Conditional arithmetic only',publicAcceptance:'NOT_RUN',
    unit:'raw tCAW',prices,charges,columns:['step','aCredit','bCredit','cCredit','stake','vault'],
    predictions:predictions()},(_,v)=>typeof v==='bigint'?String(v):v,2));
}
