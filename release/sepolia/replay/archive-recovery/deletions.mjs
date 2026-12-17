// Re-run real payload validation per mask in disposable processes. No
// binary result, missing path or successful replay changes the reader plan.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {sha,accept} from '../diverse/engines.mjs';
import {fromGeth} from '../receipts/compare.mjs';
import {requireObserver} from '../portable-inputs/measure.mjs';
import {splitReview,selectBinary,diagnostic} from './review.mjs';
import {prepare,write,scratch} from './deletion-input.mjs';

const modules=async observer=>{
  const dir=requireObserver(observer);
  const load=name=>import(pathToFileURL(join(dir,name+'.mjs')).href);
  return {...await load('driver'),...await load('compare'),...await load('inputs'),...await load('reviewed')};
};

// For this experiment we need actual negative verdicts. Never turn a
// timeout, generic exception, missing program or malformed output into one.
export function verdict(output,root){
  assert.ok(Buffer.isBuffer(output) && output.length===43);
  assert.equal('0x'+output.subarray(0,32).toString('hex'),root);
  assert.equal(output.readBigUInt64LE(33),11155111n);
  assert.equal(output.readUInt16LE(41),0x1501);
  assert.ok(output[32]===0 || output[32]===1);
  return output[32]===1;
}

function guests(folder,{input,requestRoot},binarySha256){
  const path=join(folder,'ethrex');
  const executable=snapshot(process.env.CAW_ETHREX,64*1048576);
  assert.equal(sha(executable),binarySha256);
  writeFileSync(path,executable,{flag:'wx',mode:0o700});
  const env={LANG:'C',LC_ALL:'C',HOME:folder};
  const options={input,env,cwd:folder,timeout:480000,killSignal:'SIGKILL',maxBuffer:8192,stdio:['pipe','pipe','pipe']};
  const rust=execFileSync(path,[],options);
  const script=fileURLToPath(new URL('../diverse/eels/run.py',import.meta.url));
  const python=execFileSync(resolve(process.env.CAW_EELS_PYTHON),['-B','-P',script],{
    ...options,env:{...env,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(process.env.CAW_EELS_SOURCE)}});
  const ethrex=verdict(rust,requestRoot),eels=verdict(python,requestRoot);
  const full=ethrex?{engines:['Ethrex'],requestRoot,validationResult:accept(rust,requestRoot),binarySha256}:null;
  return {ethrex,eels,full};
}

export function missingNode(error,absent){
  assert.equal(error.status,1);
  assert.equal(error.signal,null);
  assert.equal(error.stdout.length,0);
  const match=/missing trie node ([0-9a-f]{64})\b/.exec(error.stderr.toString('utf8'));
  assert.ok(match,'unclassified Geth response');
  const item=absent.find(x=>x.hash==='0x'+match[1]);
  assert.ok(item,'unexpected missing commitment');
  return item.path;
}

function run(p,variant,api,tools,binary){
  const folder=scratch(),guest=scratch();
  try{
    const {body,header}=p.data;
    const {witness,input,absent,mask,included,sha256}=variant;
    for(const [key,value] of Object.entries({body,header,witness,prior:{carry:false}}))write(folder,key,value);
    const row={mask,included,inputSha256:sha256};
    let observed;
    try{observed=JSON.parse(tools.run(folder,header.hash,true))}
    catch(error){row.missing=missingNode(error,absent)}
    const {eels,ethrex,full}=guests(guest,variant,binary);
    row.geth=!!observed;
    row.eels=eels;
    row.ethrex=ethrex;
    if(observed){
      const roots=tools.commitments(folder,header.hash);
      for(const key of ['StateRoot','ParentHash','Hash','ReceiptsRoot','TransactionsRoot']){
        assert.equal(roots[key],header[key[0].toLowerCase()+key.slice(1)]);
      }
      assert.deepEqual(observed.point,{number:p.block,hash:header.hash,stateRoot:header.stateRoot,gasUsed:Number(header.gasUsed)});
    }
    if(row.geth && eels && ethrex){
      const prev=api.parent(input,header);
      const geth=fromGeth(folder,header.hash);
      const result=api.python(input,guest);
      assert.deepEqual(result.anchors,[[prev.hash,prev.stateRoot],[header.hash,header.stateRoot]]);
      assert.deepEqual(result.before,observed.before);
      assert.deepEqual(result.after,observed.after);
      row.receipts=api.verify(input,header,geth,result.report,full,observed.rows,result.rows);
      assert.equal(row.receipts.matched,body.transactions.length);
      assert.equal(BigInt(row.receipts.blockGas),BigInt(header.gasUsed));
    }
    return row;
  }finally{
    rmSync(folder,{recursive:true,force:true});
    rmSync(guest,{recursive:true,force:true});
  }
}

export async function deletions(observer,base,log=()=>{},review=[]){
  const api=await modules(observer);
  const binary=selectBinary(api.reviewedBinary,review);
  const work=scratch();
  try{
    const tools=api.drivers(work),blocks=[];
    let disagreements=0;
    for(const block of [12332195,12333044]){
      const p=await prepare(block,join(base,String(block)));
      const rows=[];
      for(let mask=2**p.plan.length-1;mask>=0;mask--){
        const row=run(p,p.subset(mask),api,tools,binary);
        log(block,row);
        if(row.geth!==row.eels || row.geth!==row.ethrex)disagreements++;
        if(!rows.length)assert.ok(row.receipts,'complete plan must replay');
        else if(row.receipts)assert.deepEqual(row.receipts,rows[0].receipts);
        rows.push(row);
      }
      assert.equal(new Set(rows.map(x=>x.inputSha256)).size,rows.length);
      blocks.push({block,hash:p.data.header.hash,requestRoot:p.full.requestRoot,plan:p.plan,rows});
    }
    return {scope:'HISTORICAL_EXECUTION_SUBSETS_ONLY',blocks,disagreements,binary,
      initialTrustEstablished:false,independentOperator:false,standardPlanChanged:false,publicActivation:false};
  }finally{rmSync(work,{recursive:true,force:true})}
}

// Narrow execution path for a reader evaluating the last sibling from #96.
// No variant is considered until prepare() accepts the complete second block.
// The production planner still needs every selected path. This creates no
// reduced witness cache or executable, and never reads a prior verdict.
export async function lastSibling(observer,base,log=()=>{},review=[]){
  const api=await modules(observer);
  const binary=selectBinary(api.reviewedBinary,review);
  const work=scratch();
  try{
    const block=12333044,tools=api.drivers(work);
    const p=await prepare(block,join(base,String(block)));
    assert.deepEqual(p.plan.map(x=>x.path),['ad0','a59d','6c','a3']);
    const rows=[];
    for(const mask of [15,7,14,6]){
      const row=run(p,p.subset(mask),api,tools,binary);
      log(block,row);
      rows.push(row);
    }
    const result={block,hash:p.data.header.hash,requestRoot:p.full.requestRoot,plan:p.plan,rows};
    return {scope:'HISTORICAL_A3_COMPARISON_ONLY',binary,result,
      initialTrustEstablished:false,independentOperator:false,standardPlanChanged:false,publicActivation:false};
  }finally{rmSync(work,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const {paths,review}=splitReview(process.argv.slice(2),true);
    assert.equal(paths.length,2);
    const result=await deletions(resolve(paths[0]),resolve(paths[1]),
      (block,row)=>console.error(block,JSON.stringify(row)),review);
    console.log(JSON.stringify(result,null,2));
    if(result.disagreements)process.exitCode=2;
  }catch(error){
    console.error('INCOMPLETE.',diagnostic(error));
    console.error('Use deletions.mjs OBSERVER READY [--operator-reviewed-binary SHA256] with all seven paths.');
    process.exitCode=2;
  }
}
