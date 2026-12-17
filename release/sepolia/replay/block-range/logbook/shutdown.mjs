// Exercise acquisition interruption, source loss and offline recovery. Only
// the collector process spawned by this test is stopped. No signing or app.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {input} from '../state/state.mjs';
import {recover,unpack,selected,flags} from './recover.mjs';
import {example,serve} from './rehearsal.mjs';
import {fingerprint} from './fingerprint.mjs';
import {transfer} from './verify.mjs';

const script=fileURLToPath(new URL('./retain.mjs',import.meta.url));
function run(...args){
  const child=spawn(process.execPath,[script,...args],{env:{},stdio:['ignore','pipe','pipe'],
    windowsHide:true,timeout:90000});
  let out='',err='';
  child.stdout.on('data',b=>{out+=b});
  child.stderr.on('data',b=>{err+=b});
  return {child,done:once(child,'close').then(([status,signal])=>({status,signal,out,err}))};
}
function success({status,signal,out,err}){
  assert.equal(status,0);assert.equal(signal,null);assert.equal(err,'');
  return JSON.parse(out);
}
function failure({status,signal,out,err},expected){
  assert.equal(status,2);assert.equal(signal,null);assert.equal(out,'');
  assert.equal(err,'INCOMPLETE. no verified '+expected+'\n');
}

export async function shutdown(dir,files,options,at,cut,byHash=false){
  const {end,tip,binding,roles}=options;
  assert(Number.isSafeInteger(cut)&&cut>0&&cut<end);
  const src=unpack(files,end);
  const path=k=>join(dir,k);
  mkdirSync(dir,{mode:0o700});
  writeFileSync(path('roles'),JSON.stringify(roles),{flag:'wx',mode:0o600});
  const args=[String(end),tip,binding,path('roles')];
  const cache=path('partial');
  let first,stopped=false;
  const old=await serve(src,0,n=>{
    if(n!==cut||stopped)return;
    // The child has finished the previous write before the next request.
    stopped=first.child.kill('SIGKILL');
  });
  try{
    first=run('--retain',cache,...args,old.url);
    const attempt=await first.done;
    assert(stopped&&attempt.signal==='SIGKILL'&&attempt.status===null);
    assert.equal(attempt.out,'');
  }finally{await old.stop()}
  assert.equal(old.counts.proofs,4);
  assert(existsSync(join(cache,'header-'+(cut+1)+'.json')));
  assert(!existsSync(join(cache,'header-'+cut+'.json')));
  const early=path('early');
  failure(await run('--offline',early,...args,cache).done,'header '+cut);
  assert(!existsSync(early));

  // Only the older part of the range remains. No terminal header, new
  // receipts or account paths can be fetched from this second source.
  const older=items=>new Map([...items].filter(([height])=>height<=cut));
  const next=await serve({blocks:older(src.blocks),batches:older(src.batches),proofs:[]},1,undefined,byHash);
  const url=(byHash?'tx+':'')+next.url;
  let retained;
  try{
    const fresh=path('without-cache');
    failure(await run('--retain',fresh,...args,url).done,'header '+end);
    const count=next.requests;
    retained=success(await run('--retain',cache,...args,url).done);
    const batches=older(src.batches);
    const total=[...batches.values()].reduce((n,[rows])=>n+rows.length,0);
    const extraHeads=byHash?batches.size:0;
    const lookups=byHash?total:batches.size;
    assert.equal(next.requests-count,1+cut+extraHeads+lookups);
    assert.equal(next.counts.headers,cut+extraHeads);
    assert.equal(next.counts.receipts,lookups);
    assert.equal(next.counts.proofs,0);
    assert.equal(retained.metrics[0].header.used,end-cut);
    assert.equal(retained.metrics[0].account.used,4);
    assert.equal(retained.metrics[1].account.used,0);
    assert.equal(retained.reopenedFromDisk,true);
  }finally{await next.stop()}

  // Open in a new process, with neither listener present. No account
  // selection or expected answer was given to the collecting processes.
  const out=path('disconnected');
  const report=success(await run('--offline',out,...args,cache).done);
  assert.equal(report.metrics.length,1);
  assert.equal(report.metrics[0].header.used,end);
  assert.equal(report.metrics[0].account.used,4);
  assert.deepEqual(JSON.parse(input(join(out,'report.json'))),report);
  const saved=['blocks','receipts','proofs'].map(k=>input(join(out,k+'.ndjson')));
  const reopened=recover(saved,options);
  const handoff=transfer(reopened,at-1,at);
  // Only the test parent has access to the withheld baseline.
  const expected=recover(files,options);
  assert.deepEqual(reopened,expected);
  if(end===12)for(const name of ['mist','fern'])for(const n of [11,12])
    assert.deepEqual(selected(reopened,n,name),selected(expected,n,name));
  return {scope:'LOCAL_ARCHIVE_INTERRUPTION',blocks:end,receipts:reopened.receipts,
    abruptProcessStop:true,cacheAloneInitiallyFailed:true,remainingSourceAloneFailed:true,
    reusedHeaders:end-cut,reusedProgramPaths:4,additionalHeaders:cut,priorSourceOffline:true,
    allSourcesOfflineAtReopen:true,viewsCompared:reopened.views.size,
    names:report.names,posts:report.posts,reverted:report.failed,handoff,
    completeViewsSHA256:fingerprint(reopened),
    ...(byHash?{secondSource:'individual receipts only',individualLookups:next.counts.receipts}:{}),
    separateAdministration:false,powerLossTested:false,...flags};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [dir,task,...extra]=process.argv.slice(2);
    const byHash=task?.startsWith('individual-');
    const mode=byHash?task.slice('individual-'.length):task;
    let args;
    if(mode==='example'&&!extra.length)args=[...example(),7];
    else{
      assert(mode==='trial'&&extra.length===6);
      const [tip,binding,rolesFile,...paths]=extra;
      const roles=JSON.parse(input(rolesFile));
      const points=[7,13,17,19,20,25,97,98,99,169,170];
      args=[paths.map(p=>input(p)),{end:170,tip,binding,points,roles},20,78];
    }
    console.log(JSON.stringify(await shutdown(dir,...args,byHash),null,2));
  }catch{
    console.error('INCOMPLETE. Check the source history, selected pins, fresh POSIX directory and loopback fixture.');
    process.exitCode=2;
  }
}
