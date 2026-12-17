// Sequential budget arithmetic only. These hypothetical charges are not
// measurements, transaction suggestions or a relaxation of the deployment gate.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {classify,compare} from './capacity.mjs';

function amount(n,limit=Number.MAX_SAFE_INTEGER){
  assert(Number.isSafeInteger(n)&&n>=0&&n<=limit,'resource amount');
  return n;
}

// Each item must fit before it consumes its own charge. The two maxima
// may occur at different positions. Earlier charges cannot be used twice.
export function required(items){
  assert(Array.isArray(items)&&items.length>0&&items.length<=64);
  let execution=0,state=0,chargedE=0,chargedS=0,executionAt=0,stateAt=0;
  for(const [i,row] of items.entries()){
    const {reservation:r}=classify(Number.MAX_SAFE_INTEGER,0,[row.limit]);
    const e=amount(chargedE+r.execution),s=amount(chargedS+r.state);
    if(e>execution){execution=e;executionAt=i+1}
    if(s>state){state=s;stateAt=i+1}
    chargedE=amount(chargedE+amount(row.execution,r.execution));
    chargedS=amount(chargedS+amount(row.state,r.state));
  }
  return {execution,state,executionAt,stateAt,chargedE,chargedS};
}

export function fits(items,executionRoom,stateRoom){
  const x=required(items);
  amount(executionRoom);
  amount(stateRoom);
  return executionRoom>=x.execution&&stateRoom>=x.state;
}

function orders(indices){
  if(!indices.length)return [[]];
  return indices.flatMap(i=>orders(indices.filter(j=>j!==i)).map(tail=>[i,...tail]));
}

export function study(){
  const {cases}=compare();
  const charges=[[1000000,400000],[1000000,600000],[4000000,2000000],[12000000,5000000]];
  const rows=cases.slice(0,4).map(({role,limits},i)=>({
    role,limit:limits[0],execution:charges[i][0],state:charges[i][1]}));
  assert.deepEqual(rows.map(x=>x.role),['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet']);
  const a=cases[4],b=cases[9];
  assert.deepEqual(a.limits,b.limits);
  const left=a.limit-a.used,later=b.limit-b.used;
  const permutations=orders([0,1,2,3]).map(order=>{
    const sequence=order.map(i=>rows[i]);
    const peak=required(sequence);
    const e=peak.execution,s=peak.state;
    // Five original comparisons plus both state boundaries. At the second
    // header use the smallest remaining room in both dimensions.
    const conditions=[[left,a.limit],[a.limit,left],[left,left],[e,s],[e-1,s],
                      [a.limit,s],[a.limit,s-1],[later,later]];
    return {order,peak,outcomes:conditions.map(([x,y])=>fits(sequence,x,y))};
  });
  const labels=['execution-heavy','state-heavy','both','joint-peak','one-below-execution',
    'state-peak','one-below-state','later-both'];
  const passed=labels.map((_,i)=>permutations.filter(r=>r.outcomes[i]).length);
  return {scope:'SYNTHETIC_SEQUENTIAL_RESERVATIONS',sourceComment:'7790616213',
    actualHistoricalSplit:false,actualCharges:false,validDeploymentOrderTested:false,
    transactionInclusionProven:false,signingEnabled:false,approvedWei:'0',
    samples:[a,b].map(({block,limit,used,classification})=>({block,limit,used,simultaneous:classification})),
    rows,labels,passed,permutations};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(study(),null,2));
