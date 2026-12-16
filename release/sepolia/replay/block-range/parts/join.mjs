// This receiver never opens a network connection. A surviving partial export
// needs neither a manifest from the builder nor an application-specific index.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readRecord,pathOf,blockFile,proofFile,hex,height,number,hash} from './capture.mjs';
import {ordinaryBlocks,ordinaryNodes} from '../ordinary.mjs';
import {restore} from '../tip.mjs';

export class Missing extends Error{
  constructor(role,n){
    super('INCOMPLETE '+role+' '+n);
    this.role=role;
    this.at=n;
  }
}
function archive(folders){
  assert(Array.isArray(folders)&&folders.length>0&&folders.length<=16);
  const dirs=folders.map(pathOf);
  assert.equal(new Set(dirs).size,dirs.length);
  const counts=dirs.map(()=>({blocks:0,proofs:0}));
  let looked=0,bytes=0,invalid=0;
  function candidate(i,file){
    // Bounded retry even if every source returns a different broken body.
    assert(++looked<=65536,'record budget');
    try{
      const result=readRecord(join(dirs[i],file));
      bytes+=Buffer.byteLength(JSON.stringify(result));
      return result;
    }catch(e){
      if(e.code!=='ENOENT')reject();
    }finally{assert(bytes<=64<<20,'decoded data budget')}
  }
  function reject(){assert(++invalid<=512,'invalid record budget')}
  return {dirs,counts,candidate,reject,summary:()=>({parts:counts,rejected:invalid})};
}
// The generic decoder verifies signatures, bodies, withdrawals and labels. At
// most 64 contiguous blocks are tried per batch. A bad segment is bisected
// from its younger edge, keeping the external commitment for every retry.
export async function selectRange(decoder,first,n,tip,folders){
  assert(number(first)&&number(n)&&n>=first&&n-first<4096&&hash(tip));
  const source=archive(folders);
  let attempts=0,used=0,transactions=0;
  const segments=[];
  async function take(lo,hi,end){
    for(let i=0;i<source.dirs.length;i++){
      const rows=[];
      let expected=end;
      for(let k=hi;k>=lo;k--){
        const row=source.candidate(i,blockFile(k));
        if(!row)break;
        if(row.hash!==expected||row.number!==hex(k)||!hash(row.parentHash)){
          source.reject();break;
        }
        rows.push(row);
        expected=row.parentHash;
      }
      if(rows.length!==hi-lo+1)continue;
      assert(++attempts<=(n-first+1)*2+256,'retry limit');
      let checked;
      try{
        checked=await ordinaryBlocks(decoder,async(m,args)=>{
          if(m==='eth_chainId')return '0xaa36a7';
          assert(m==='eth_getBlockByNumber' && args[1]===true);
          return rows[hi-Number(args[0])];
        },lo,hi,end);
      }catch(e){
        if(e.code==='ENOENT'||e.code==='EACCES')throw e;
        source.reject();continue;
      }
      assert((used+=checked.blocks.length)<=(16<<20),'combined range');
      transactions+=checked.txs;
      source.counts[i].blocks+=rows.length;
      segments.push(checked);
      return expected;
    }
    if(lo===hi)throw new Missing('block',hi);
    const mid=lo+Math.floor((hi-lo)/2);
    return take(lo,mid,await take(mid+1,hi,end));
  }
  let prior=tip;
  for(let last=n;last>=first;last-=64)prior=await take(Math.max(last-63,first),last,prior);
  const root=segments[0].stateRoot;
  const blocks=Buffer.concat(segments.reverse().map(s=>s.blocks));
  return {blocks,prior,root,transactions,source};
}
// Public archive transport cannot override any of these funded checks.
export async function assemble(reader,decoder,lock,n,tip,folders){
  assert(height(n)&&n>=4);
  const {blocks,root,transactions,source}=await selectRange(decoder,1,n,tip,folders);
  // This also checks the complete genesis binding and the fixed program lock.
  const targets=JSON.parse(execFileSync(resolve(reader),['--plan',String(n),tip,resolve(lock)],
    {input:blocks,stdio:['pipe','pipe','pipe'],env:{},maxBuffer:4096,timeout:90000,killSignal:'SIGKILL'}));
  assert(Array.isArray(targets)&&targets.length===4&&new Set(targets).size===4);
  const request={height:n,targets};
  return {blocks,request,root,transactions,source};
}
export async function selectProofs(decoder,n,root,request,source){
  assert(number(n)&&hash(root)&&request.height===n&&request.targets.length===4);
  const chosen=new Map();
  for(const [index,a] of request.targets.entries()){
    for(let i=0;i<source.dirs.length;i++){
      const p=source.candidate(i,proofFile(n,a));
      if(!p)continue;
      try{
        await ordinaryNodes(decoder,async m=>m==='eth_chainId'?'0xaa36a7':p,n,root,[a]);
      }catch(e){
        if(e.code==='ENOENT'||e.code==='EACCES')throw e;
        source.reject();continue;
      }
      chosen.set(a,p);
      source.counts[i].proofs++;
      break;
    }
    if(!chosen.has(a))throw new Missing('account path',index+1);
  }
  return ordinaryNodes(decoder,async(m,args)=>m==='eth_chainId'?'0xaa36a7':chosen.get(args[0]),
    n,root,request.targets);
}

export async function recover(reader,decoder,lock,n,tip,folders,newDir){
  const {blocks,request,root,transactions,source}=await assemble(reader,decoder,lock,n,tip,folders);
  const nodes=await selectProofs(decoder,n,root,request,source);
  const accepted=restore(reader,lock,n,tip,newDir,blocks,nodes);
  return {...accepted,transactions,...source.summary(),offlineSelection:true};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,r,d,lock,n,tip,...rest]=process.argv.slice(2);
  try{
    assert(/^[1-9][0-9]{0,3}$/.test(n));
    let result;
    if(mode==='plan')result=(await assemble(r,d,lock,+n,tip,rest)).request;
    else{
      assert.equal(mode,'recover');
      result=await recover(r,d,lock,+n,tip,rest.slice(1),rest[0]);
    }
    console.log(JSON.stringify(result,null,2));
  }catch(e){
    console.error(e instanceof Missing?e.message:
      'INCOMPLETE. join.mjs plan|recover CHECK DECODE LOCK END TIP [NEW_DIR] PART ...');
    process.exitCode=1;
  }
}
