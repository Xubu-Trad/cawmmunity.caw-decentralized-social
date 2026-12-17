// Joint headroom, not a transaction plan. Inputs and order restrictions
// are hypothetical. There is no RPC, deployment or signing on this path.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {required,study} from './sequential.mjs';

// Keep whole pairs together. A smaller peak on one dimension can require
// more of the other. Equal pairs keep all their witnesses.
export function capacityPairs(rows,before=[]){
  assert(Array.isArray(rows)&&rows.length>=1&&rows.length<=8);
  assert(Array.isArray(before)&&before.length<=rows.length*(rows.length-1));
  const deps=rows.map(row=>{required([row]);return new Set()});
  for(const pair of before){
    assert(Array.isArray(pair)&&pair.length===2&&pair.every(i=>Number.isInteger(i)&&i>=0&&i<rows.length));
    const [a,b]=pair;
    assert(a!==b&&!deps[b].has(a));
    deps[b].add(a);
  }
  const pairs=new Map(),seen=new Set();
  let orders=0;
  function visit(order){
    if(order.length===rows.length){
      const {execution,state}=required(order.map(i=>rows[i]));
      const key=execution+'/'+state;
      if(!pairs.has(key))pairs.set(key,{execution,state,witnesses:[]});
      pairs.get(key).witnesses.push(order.join(''));
      orders++;
      return;
    }
    for(let i=0;i<rows.length;i++){
      if(seen.has(i)||![...deps[i]].every(j=>seen.has(j)))continue;
      seen.add(i);
      visit([...order,i]);
      seen.delete(i);
    }
  }
  visit([]);
  assert(orders>0,'cyclic prerequisites');
  const frontier=[];
  let best=Infinity;
  for(const pair of [...pairs.values()].sort((a,b)=>a.execution-b.execution||a.state-b.state)){
    if(pair.state>=best)continue;
    frontier.push(pair);
    best=pair.state;
  }
  const separate=[frontier[0].execution,best];
  return {orders,frontier,separate,separateFits:frontier[0].state===best};
}

export function possible(result,execution,state){
  assert([execution,state].every(n=>Number.isSafeInteger(n)&&n>=0));
  return result.frontier.some(p=>p.execution<=execution&&p.state<=state);
}

export function experiment(){
  const {rows,permutations}=study();
  const free=capacityPairs(rows);
  const dependency=capacityPairs(rows,[[0,1],[1,2],[2,3]]);
  const minimal=capacityPairs([{limit:8,execution:0,state:5},{limit:8,execution:5,state:0}]);
  const boundaries=k=>[...new Set(free.frontier.flatMap(p=>[p[k]-1,p[k]]))].sort((a,b)=>a-b);
  const grid=[];
  for(const e of boundaries('execution'))for(const s of boundaries('state')){
    const orders=permutations.filter(p=>e>=p.peak.execution&&s>=p.peak.state).map(p=>p.order.join(''));
    assert.equal(possible(free,e,s),orders.length>0);
    assert.equal(possible(dependency,e,s),orders.includes('0123'));
    grid.push({execution:e,state:s,orders});
  }
  return {scope:'SYNTHETIC_ORDER_FRONTIER',review:'7792526490',actualCharges:false,actualHistoricalSplit:false,
    validDeploymentOrderTested:false,publicInclusion:false,spending:false,signing:false,approvedWei:'0',
    free,dependency,minimal,comparisons:permutations.length*grid.length,grid};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(experiment(),null,2));
