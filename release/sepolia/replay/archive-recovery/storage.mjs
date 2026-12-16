// The sample is inferred from the published totals. Recompute all writing
// accounts separately so no conclusion depends on an assumed fifth account.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {word} from '../../observer/state.mjs';
import {positions} from '../portable-inputs/positions.mjs';
import {cwd,offline} from '../onboard/source.mjs';
import {hash,prepare,scratch,write} from './deletion-input.mjs';

const {keccak256}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const empty=keccak256('0x80');
const source=file=>fileURLToPath(new URL(file,import.meta.url));

const asWord=field=>word(field==='0x'?0:field);

// Reopen the observed rows only after requiring the paired Geth/EELS
// comparison to agree on all values, roots and the exact query order.
async function boundaries(p,folder){
  const check=await positions(p.block,'files',p.cache);
  assert.equal(check.inputSha256,p.full.sha256);
  assert.equal(check.report.querySha256,hash(p.queries));
  write(folder,'readset',p.queries);
  const env={LANG:'C',LC_ALL:'C',HOME:folder,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(process.env.CAW_EELS_SOURCE)};
  const output=execFileSync(resolve(process.env.CAW_EELS_PYTHON),
    ['-B','-P',source('../portable-inputs/positions.py')],
    {input:p.full.input,timeout:480000,maxBuffer:2*1048576,stdio:['pipe','pipe','pipe'],env,cwd:folder});
  const {anchors,rows}=JSON.parse(output);
  assert.deepEqual(anchors,[p.data.stats.parentRoot,p.data.header.stateRoot]);
  assert.equal(hash(rows[0]),check.report.parentSha256);
  assert.equal(hash(rows[1]),check.report.afterSha256);
  return rows;
}

// Include collateral rows whose final clear touches the very same key
// in another account. This is a plausible match, not reviewer attribution.
export function comparison(p){
  const plan=new Set(p.plan.map(x=>x.address));
  const cleared=new Set();
  for(const [address,writes] of p.rows){
    if(!plan.has(address))continue;
    for(const [slot,changes] of writes)if(changes.at(-1)[1]==='0x')cleared.add(slot);
  }
  return p.rows.flatMap(([address,writes],i)=>plan.has(address) ||
    writes.some(([slot,list])=>cleared.has(slot) && list.at(-1)[1]==='0x') ? [i] : []);
}

export function changed(p,[parent,end],selection){
  const sample=[];
  const selected=new Set(selection);
  let words=0,deletions=0,changes=0;
  for(const [i,[address,writes]] of p.rows.entries()){
    if(!selected.has(i))continue;
    assert.equal(parent[i][0],address);
    assert.equal(end[i][0],address);
    const before=parent[i][1]?.[3]??empty,after=end[i][1]?.[3]??empty;
    const initial=new Map(parent[i][2]),result=new Map(end[i][2]);
    const final=[],all=[];
    for(const [slot,list] of writes){
      const key=asWord(slot);
      let index=-1;
      for(const [step,raw] of list){
        const n=Number(asWord(step));
        assert.ok(Number.isSafeInteger(n) && n>=0 && n>index && n<=p.data.body.transactions.length+1);
        index=n;
        all.push({key,value:asWord(raw),index});
      }
      assert.ok(list.length);
      const last=all.at(-1);
      assert.equal(result.get(key),last.value);
      assert.ok(initial.has(key));
      final.push(last);
    }
    words+=initial.size;
    for(const [key,value] of result){
      if(value!==initial.get(key)){
        assert.ok(final.some(x=>x.key===key));
        changes++;
        if(value===word(0))deletions++;
      }
    }
    sample.push({before,after,final,all});
  }
  assert.equal(sample.length,selection.length);
  return {sample,counts:{accounts:sample.length,words,changes,deletions}};
}

const orders=['access-list','write-first','clear-first','after-each-index'];
export function trials(p,values){
  const byMask=Array.from({length:2**p.plan.length},()=>({}));
  let reference;
  for(const {mask,order,missing,steps,trace} of values){
    assert.ok(Number.isInteger(mask) && byMask[mask] && orders.includes(order) && !byMask[mask][order]);
    if(missing===undefined){
      byMask[mask][order]='MATCH';
      if(order==='after-each-index'){
        assert.ok(Number.isSafeInteger(steps) && steps>0);
        assert.match(trace,/^0x[a-f0-9]{64}$/);
        if(!reference)reference={trace,steps};
        else assert.deepEqual({trace,steps},reference);
      }
    }else{
      const i=p.plan.findIndex(v=>v.hash===missing);
      assert.ok(i>=0 && !(mask & (1<<i)) && steps===undefined && trace===undefined);
      byMask[mask][order]='MISSING_'+p.plan[i].path;
    }
  }
  assert.ok(byMask.every(row=>Object.keys(row).length===orders.length));
  assert.ok(Object.values(byMask.at(-1)).every(x=>x==='MATCH'));
  assert.ok(reference);
  return {byMask,reference};
}

export async function storage(p){
  const folder=scratch();
  try{
    const rows=await boundaries(p,folder);
    const run=selection=>{
      const {sample,counts}=changed(p,rows,selection);
      const input=JSON.stringify({base:p.base,extras:p.nodes,sample});
      const output=execFileSync('go',['run','-mod=readonly',source('./final-writes.go')],
        {input,env:offline(),cwd,timeout:240000,stdio:['pipe','pipe','pipe'],maxBuffer:1048576});
      return {counts,selectionSha256:hash(selection),...trials(p,JSON.parse(output))};
    };
    const candidate=comparison(p);
    const writing=p.rows.flatMap(([,writes],i)=>writes.length?[i]:[]);
    const inferred=run(candidate),all=run(writing);
    assert.equal(all.counts.changes,rows[0].reduce((n,[,,keys],i)=>
      n+keys.filter(([,v],j)=>v!==rows[1][i][2][j][1]).length,0));
    return {block:p.block,plan:p.plan.map(x=>x.path),fullInputSha256:p.full.sha256,
      inferredAccountIndices:candidate,inferred,all};
  }finally{rmSync(folder,{recursive:true,force:true})}
}

export async function samples(dir,note=()=>{}){
  const results=[];
  for(const block of [12332195,12333044]){
    const p=await prepare(block,join(dir,String(block)));
    const report=await storage(p);
    note(report);
    results.push(report);
  }
  return {scope:'ACCESS_LIST_WRITE_EXPERIMENT_ONLY',results,independentOperator:false,
    standardPlanChanged:false,currentTrustEstablished:false,publicActivation:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    assert.equal(process.argv.length,3);
    const result=await samples(resolve(process.argv[2]),r=>console.error(r.block,r.all.counts));
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('INCOMPLETE. Verify full proofs, paired account reads, storage traces and missing-node identities.');
    process.exitCode=2;
  }
}
