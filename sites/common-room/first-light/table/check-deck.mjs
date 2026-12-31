// Optional exhaustive check of the exact production evaluator. Pure local
// calculation using five distinct cards. No shuffling, browser or accounts.
import assert from 'node:assert/strict';
import {lanternRules} from './rules.mjs';
const {evaluate}=lanternRules();
function choose(n,k){
  let r=1;
  for(let i=1;i<=k;i++)r=r*(n-i+1)/i;
  return r;
}

// For each class, independently count different rank selections and
// suit assignments per selection. Include the ace-low and ace-high runs.
const nonRuns=choose(13,5)-10;
const multiplicities={
  high:[nonRuns,4**5-4],
  pair:[13*choose(12,3),choose(4,2)*4**3],
  two:[choose(13,2)*11,choose(4,2)**2*4],
  three:[13*choose(12,2),choose(4,3)*4**2],
  straight:[10,4**5-4],
  flush:[nonRuns,4],
  full:[13*12,choose(4,3)*choose(4,2)],
  four:[13*12,4],
  straightFlush:[10,4]
};
const groups=new Map(Object.keys(multiplicities).map(k=>[k,new Map()]));
let n=0;
for(let a=0;a<48;a++)
  for(let b=a+1;b<49;b++)
    for(let c=b+1;c<50;c++)
      for(let d=c+1;d<51;d++)
        for(let e=d+1;e<52;e++){
          const {rank,score}=evaluate([a,b,c,d,e]);
          const counts=groups.get(rank);
          assert(counts&&Number.isSafeInteger(score)&&score>0);
          counts.set(score,(counts.get(score)??0)+1);
          n++;
        }
assert.equal(n,choose(52,5));
let last=0,total=0,scores=0;
const rows={};
for(const [name,[distinct,ways]] of Object.entries(multiplicities)){
  const bins=groups.get(name);
  assert.equal(bins.size,distinct,name);
  const values=[...bins.keys()];
  assert(Math.min(...values)>last,name);
  last=Math.max(...values);
  for(const count of bins.values())assert.equal(count,ways,name);
  rows[name]=bins.size*ways;
  total+=rows[name];
  scores+=bins.size;
}
assert.equal(total,n);
assert.equal(scores,7462);
console.log(JSON.stringify({scope:'five-card combinations only',hands:n,scores,rows}));
