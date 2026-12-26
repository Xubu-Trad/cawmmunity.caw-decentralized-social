// #109, alternatives for the original fee and the follow in #108.
// This is an accounting comparison. It cannot send, stake or change a rule.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {terms} from './choices.mjs';
import {split,unit} from './timing.mjs';

const amount=n=>BigInt(n)*unit;
const waiting=amount(terms('post','appendix').pool);
const follow=terms('follow','appendix');
const blocks=n=>Number.isSafeInteger(n)&&n>=0&&n<=1_000_000;
const show=o=>JSON.parse(JSON.stringify(o,(_,v)=>typeof v==='bigint'?String(v):v));

// Each payment keeps its own exclusions. Age is counted per deposit, not
// per wallet or username. These are two leaves in the disclosed order.
export function eligible(lots,at,age,excluded){
  assert(blocks(at)&&blocks(age)&&Array.isArray(lots)&&lots.length<=64);
  assert(typeof excluded==='string'&&excluded);
  const weights=[0n,0n];
  const holders=new Map();
  for(const {leaf,owner,start,end,principal} of lots){
    assert(leaf===0||leaf===1);
    assert(typeof owner==='string'&&owner.length&&blocks(start)&&
      (end===null||blocks(end)&&end>=start));
    assert(typeof principal==='bigint'&&principal>0n&&principal<2n**128n);
    if(start<=at&&(end===null||at<end)){
      assert(!holders.has(leaf)||holders.get(leaf)===owner);
      holders.set(leaf,owner);
    }
    if(owner!==excluded&&at>=start+age&&(end===null||at<end))weights[leaf]+=principal;
  }
  return weights;
}

// A fee is a release opportunity only if that fee itself executes. No
// operator clock, keeper or assumed future revenue. The last slice takes
// what is still owed. If no one qualifies, no slice is consumed.
export function portion(balance,remaining,weights){
  assert(typeof balance==='bigint'&&balance>=0n&&balance<2n**128n);
  assert(Number.isSafeInteger(remaining)&&remaining>=0&&remaining<=64);
  assert(Array.isArray(weights)&&weights.length===2&&weights.every(v=>typeof v==='bigint'&&v>=0n&&v<2n**128n));
  assert((balance===0n)===(remaining===0));
  if(!remaining||!weights.some(Boolean))return {balance,remaining,left:0n,right:0n};
  const delta=balance/BigInt(remaining);
  // Match the proposed whole-token comparisons even at base-unit scale.
  const {left,right}=split(delta,...weights);
  return {balance:balance-delta,remaining:remaining-1,left,right};
}

// Proposed reserve is the FIRST fee. Writer X publishes with no eligible
// stake. The older stake and the late stake both appear afterwards. Y's
// follow is the next successful fee. Two accounts, distinct owners, no
// intervening transfer unless an explicit test changes a lot.
export function run({age=0,cooldown=0,slices=1,wait=0,more=0,exitWindow=false,
  earlier=amount(100),lateOwner='late',stay=false}={}){
  assert([age,cooldown,wait].every(blocks)&&blocks(more)&&more<=64);
  assert(Number.isInteger(slices)&&slices>0&&slices<=64);
  assert(typeof earlier==='bigint'&&earlier>=0n&&earlier<2n**128n&&
    ['late','X','Y'].includes(lateOwner)&&[exitWindow,stay].every(x=>typeof x==='boolean'));
  const pay=11+wait,request=pay+1,unlock=request+cooldown;
  assert(blocks(unlock)&&blocks(pay+more));
  const lots=earlier?[{leaf:0,owner:'early',start:2,end:null,principal:earlier}]:[];
  const principal=amount(20000);
  lots.push({leaf:1,owner:lateOwner,start:10,end:stay?null:exitWindow?unlock:request,principal});
  const rows=[];
  let balance=waiting,remaining=slices,lateQueue=0n,earlyQueue=0n;
  for(let i=0;i<=more;i++){
    const at=pay+i;
    const weights=eligible(lots,at,age,'Y');
    const {pool,charge,direct}=i?terms('post','appendix'):follow;
    if(!weights.some(Boolean)){
      rows.push({at,executed:false,charged:0n,remaining,balance});
      continue;
    }
    const current=split(amount(pool),...weights);
    const next=portion(balance,remaining,eligible(lots,at,age,'X'));
    assert.equal(amount(charge)+balance,
      amount(direct)+current.left+current.right+next.left+next.right+next.balance);
    balance=next.balance;
    remaining=next.remaining;
    earlyQueue+=next.left;
    lateQueue+=next.right;
    assert.equal(waiting,earlyQueue+lateQueue+balance);
    rows.push({at,executed:true,charged:amount(charge),direct:amount(direct),
      earlyCurrent:current.left,lateCurrent:current.right,earlyWaiting:next.left,lateWaiting:next.right,
      lateTotal:current.right+next.right,remaining,balance});
  }
  return show({age,cooldown,slices,wait,exitWindow,stay,pay,earlier,lateOwner,exitRequest:stay?null:request,
    availableAt:stay?null:unlock,principalInCooldownAtRequest:!stay&&cooldown?principal:0n,
    waiting,earlyQueue,lateQueue,balance,remaining,operatorReceives:0n,rows});
}

export function examples(){
  return {scope:'MODEL_ONLY',decimals:18,decisions:['04','08'],approved:false,contractChanged:false,
    noDelay:run(),oneBlock:run({age:1}),twoBlocks:run({age:2}),
    waitsOneMore:run({age:2,wait:1}),cooldown:run({cooldown:2}),
    fourSlices:run({slices:4}),leaves:run({slices:4,more:3}),
    stays:run({slices:4,more:3,stay:true}),
    earnsDuringCooldown:run({slices:4,more:3,cooldown:2,exitWindow:true}),
    ineligible:run({age:2,earlier:0n}),originalPayer:run({lateOwner:'X'}),
    nextPayer:run({lateOwner:'Y'})};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,2);
  console.log(JSON.stringify(examples(),null,2));
}
