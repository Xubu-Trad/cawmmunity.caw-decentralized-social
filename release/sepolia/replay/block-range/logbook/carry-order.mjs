// Compare the existing recovery reader with a closed-form two-recipient
// calculation. P and Q are two *different* names of the paying holder.
// No live state, account lookup, contract change, transaction or signature.
import {pathToFileURL} from 'node:url';
import {Distribution} from './rewards.mjs';
import {need} from '../state/trie.mjs';

const unit=10n**18n;
const tariffs=[400,2000,5000,6000]; // only the four nominal staking portions
const amount=n=>BigInt(n)*unit;
const earnings=(tree,v)=>v.realized+tree.pending(v);
function orders(left){
  if(!left.length)return [''];
  return Array.from(left).flatMap(x=>orders(left.replace(x,'')).map(rest=>x+rest));
}
const slotNames=['AB','ABP','ABPQ'].flatMap(orders);

// Closed form, no use of tree internals. If both eligible leaves lie in
// one pair, no temporary exclusion touches their common two-leaf branch.
// If they are in separate pairs, a payer leaf changes the parent on every
// payment. The left receives floor and the right receives the complement.
export function expected(order,a,b,pool,n){
  need(slotNames.includes(order)&&[a,b,pool].every(x=>typeof x==='bigint'&&x>0n)&&
    Number.isInteger(n)&&n>0&&n<=128,'comparison scope');
  const i=order.indexOf('A'),j=order.indexOf('B');
  const retained=Math.floor(i/2)===Math.floor(j/2);
  const leftStake=i<j?a:b;
  const count=BigInt(n),total=pool*count;
  const left=retained?total*leftStake/(a+b):count*(pool*leftStake/(a+b));
  const first=i<j?left:total-left;
  return {retained,A:first,B:total-first};
}

function seed(order,a,b){
  const tree=new Distribution(),names={};
  for(const id of order){
    const weight=id==='A'?a:id==='B'?b:amount(id==='P'?11:17);
    const x=names[id]={owner:id==='P'||id==='Q'?'payer':id,stake:0n,liquid:weight,realized:0n};
    tree.spend(x,weight);
    tree.stake(x,weight);
  }
  return {tree,names};
}

export function inspect(order,weightA,weightB,share,n,settle=false){
  need(slotNames.includes(order)&&[weightA,weightB].every(v=>Number.isInteger(v)&&v>=1&&v<=100000)&&
    tariffs.includes(share)&&Number.isInteger(n)&&n>0&&n<=128&&typeof settle==='boolean','test domain');
  const [a,b,fee]=[weightA,weightB,share].map(amount);
  const {tree,names}=seed(order,a,b),initial=tree.total;
  const payer={owner:'payer'},out=expected(order,a,b,fee,n);
  for(let step=1;step<=n;step++){
    tree.reward(payer,fee,a+b);
    if(settle)for(const key of order)tree.settle(names[key].index);
    const oracle=expected(order,a,b,fee,step);
    let total=0n;
    for(const id of order){
      const x=names[id],paid=earnings(tree,x);
      need(paid===(oracle[id]??0n)&&x.liquid+tree.pending(x)===paid,'earlier allocation');
      total+=paid;
    }
    need(total===BigInt(step)*fee&&tree.total===initial,'conservation');
  }
  return {slots:order,weightA,weightB,share,steps:n,carry:out.retained,
    A:String(earnings(tree,names.A)),B:String(earnings(tree,names.B)),
    comparedWithOneFloorA:String(out.A-BigInt(n)*fee*a/(a+b))};
}

export function transfer(){
  const {tree,names:{A,B}}=seed('APBQ',unit,2n*unit);
  const fee=amount(5000),payer={owner:'payer'};
  tree.reward(payer,fee,3n*unit);
  const before=earnings(tree,A);
  // Ownership changes without moving the slot. The pending claim still
  // belongs to the name and becomes ineligible for this holder's next fee.
  A.owner='payer';
  const right=earnings(tree,B);
  tree.reward(payer,fee,B.stake);
  need(earnings(tree,A)===before&&earnings(tree,B)===right+fee,'exclusion after handoff');
  tree.unstake(A,A.stake);
  need(!A.stake&&A.liquid===unit+before&&tree.pending(A)===0n,'exit keeps earned balance');
  A.owner='other';
  tree.spend(A,unit);tree.stake(A,unit);
  tree.reward(payer,fee,3n*unit);
  const after=earnings(tree,A);
  need(after>before&&after+earnings(tree,B)===3n*fee,'re-entry');
  return {earlierEarnings:String(before),duringPayerOwnership:'0',
    transferableExitCredit:String(before+unit),newEarningsAfterReentry:String(after-before)};
}

export function compare(){
  let histories=0,allocations=0,changed=0,within=0,maxDelta=0n,maxRange=0n;
  const groups=new Map();
  for(const p of slotNames)for(const fee of tariffs)for(const a of [1,2,3,7,100,20000])
    for(const b of [1,2,5,7,100,20000])for(const n of [1,3,17]){
      const result=inspect(p,a,b,fee,n);
      need(JSON.stringify(result)===JSON.stringify(inspect(p,a,b,fee,n,true)),'early settlement');
      histories++;allocations+=n;
      const delta=BigInt(result.comparedWithOneFloorA);
      if(delta!==0n)changed++;
      if(delta>maxDelta)maxDelta=delta;
      if(-delta>maxDelta)maxDelta=-delta;
      // Hold the complete set of names and stakes fixed, including those
      // excluded. Vary only the order in which names first staked.
      const id=[p.length,fee,a,b,n].join('/');
      const v=BigInt(result.A),g=groups.get(id)??{min:v,max:v};
      if(v<g.min)g.min=v;
      if(v>g.max)g.max=v;
      groups.set(id,g);
    }
  for(const {min,max} of groups.values()){
    if(max!==min)within++;
    if(max-min>maxRange)maxRange=max-min;
  }
  return {scope:'BOUNDED_REWARD_READER_COMPARISON',unit:'10^-18 trial CAW',histories,
    allocationsPerPass:allocations,passes:['lazy','settle every leaf after every payment'],
    samePopulationComparisons:groups.size,groupsWithDifferentTotalsForA:within,
    largestWithinGroupSpread:String(maxRange),largestAbsoluteDistanceFromOneFloorA:String(maxDelta),
    historiesDifferentFromSingleFloorA:changed,examples:['AB','ABP','APB','BPA','APBQ']
      .map(order=>inspect(order,1,2,5000,3)),transfer:transfer(),contractExecuted:false,
    generalProof:false,independentOperator:false,roundingAgreed:false,release:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(compare(),null,2));
