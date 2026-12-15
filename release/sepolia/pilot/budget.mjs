// Cost planning only. All ETH here is Sepolia test ETH. Nothing here is
// suitable for the release gate or for estimating another contract build.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need,paid,sha} from './roots.mjs';

export const record='41a8810c265b92460c09498d1968f6ae54ab891d9711354cf6b1487568939699';
export const baseline='75ef680264974b41949b0d7dce92be7e06fc22109c108e9cb693277c8e4e6bb3';
export const labels=["TestCaw","CawUsernameRegistration","FundedNames","FundedWallet","nightjar grant","nightjar registry approval","nightjar register","nightjar vault approval","nightjar deposit","nightjar stake","daybreak grant","daybreak registry approval","daybreak register","daybreak vault approval","daybreak deposit","daybreak stake","first post","follow","peer publication","handoff","former owner withdrawal","old recipient epoch","like","reCAW","buyer publication","buyer unstake","buyer withdrawal","peer unstake","peer withdrawal"];
export const gasPrice=999034n; // finalized block 12339373, observed base fee only
const natural=x=>Number.isSafeInteger(x)&&x>=0&&x<=60000000;
const max=(a,name)=>Math.max(...a.map(x=>x[name]));
export function summarize(runs){
  need(Array.isArray(runs)&&runs.length===3,'three runs');
  for(const r of runs){
    need(r.scope==='LOCAL_CANCUN_AND_AMSTERDAM'&&r.baseline===baseline&&r.contractRecordSha256===record&&
      r.contractAddressCount===4&&r.publicTransactions===0&&r.approvedWei==='0'&&r.independentOperators===false&&
      r.endingCredit===0&&r.withdrawn===111000&&r.rows.length===labels.length,'different experiment');
    for(const [i,x] of r.rows.entries()){
      need(x.label===labels[i]&&x.block===i+1&&x.ok===![20,21].includes(i),'wrong row or outcome');
      need([x.anvil,x.charged,x.peak,x.execution,x.state,x.checkedLimit].every(natural)&&
        x.anvil>0&&x.charged>0&&x.charged<=x.peak&&x.checkedLimit>=Math.max(x.peak,x.execution+x.state)*1.25&&
        x.checkedLimit%1000===0&&(x.ok||x.checkedLimit>=500000),'invalid metering');
    }
  }
  return labels.map((label,i)=>{
    const xs=runs.map(r=>r.rows[i]);
    return {label,charged:max(xs,'charged'),limit:max(xs,'checkedLimit'),anvil:max(xs,'anvil')};
  });
}

const groups={
  deployer:[1,2,3],participantWallet:[4],seller:[5,6,7,8,9,10,17,20],
  peer:[11,12,13,14,15,16,18,19,23,24,28,29],rejectionAllowance:[21,22],
  sponsored:[25,26,27]
};
export function budget(runs){
  const rows=summarize(runs);
  const sum=(indexes,field)=>indexes.reduce((n,i)=>n+rows[i-1][field],0);
  const all=Object.values(groups).flat().sort((a,b)=>a-b);
  need(all.length===rows.length&&all.every((x,i)=>x===i+1),'role overlap');
  const costs=Object.fromEntries(Object.entries({...groups,
    creationIncludingOneWallet:all.slice(0,4),wholeTrial:all,
    repeatAfterDeploy:[4,...all.slice(4)],threeWithFreshWallets:[...all,...all.slice(3),...all.slice(3)]
  }).map(([k,indexes])=>[k,{measured:sum(indexes,'charged'),limit:sum(indexes,'limit')}]));
  const quote=(id,price)=>{
    const cost=gas=>String(BigInt(gas)*price);
    return {id,weiPerGas:String(price),costWei:Object.fromEntries(Object.entries(costs).map(([role,v])=>[role,{
      atMeasured:cost(v.measured),atLimits:cost(v.limit)}])),
      deployerRemainingWei:String(paid-BigInt(cost(costs.deployer.limit))),
      combinedCreationHypotheticalRemainingWei:String(paid-BigInt(cost(costs.creationIncludingOneWallet.limit)))};
  };
  return {result:'PASS_WITHIN_SCOPE',scope:'LOCAL_COST_MODEL',measuredChain:'local Sepolia rules, Amsterdam',
    trials:runs.length,rows,costs,baseline,record,referenceBlock:12339373,
    prices:[quote('observed base plus assumed 0.1 gwei tip',gasPrice+100000000n),
      ...[1n,10n,30n,50n,100n].map(n=>quote(String(n)+' gwei',n*1000000000n))],
    principalWei:String(paid),breakEvenDeployerWeiPerGas:String(paid/BigInt(costs.deployer.limit)),
    maximumApprovedWei:'0',broadcastEnabled:false,
    assumptions:['Independent wallet creation and sponsors do not draw from the deployer.',
      'Each row takes the highest measured charge and checked limit of three runs.',
      'Repeats assume new participants, equivalent storage and separate sponsorship. No recovery write is included.',
      'Sponsorship is one ML-DSA publication, unstake and withdrawal per round. Reserve the full limit at each alternate sponsor.',
      'Verification reads do not transact. Retries and unrelated transactions need their own review.']};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const files=process.argv.slice(2).map(f=>readFileSync(f));
  const result=budget(files.map(x=>JSON.parse(x)));
  console.log(JSON.stringify({...result,runSha256:files.map(sha)},null,2));
}
