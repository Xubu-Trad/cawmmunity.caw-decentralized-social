// Optional test-only preload for machines that cannot hold six copies of
// the public art bundle. Pass --import before --test, see REPLIES.md.
// The parent loads the complete release. Only competing SQLite workers
// omit the embedded public asset table. Any table access fails the run.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {closeSync,openSync,fstatSync,readFileSync,readSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isMainThread} from 'node:worker_threads';

if(!isMainThread){
  const root=resolve(process.env.CAW_TECH);
  const label=p=>pathToFileURL(join(root,p)).href;
  const manifest=JSON.parse(readFileSync(join(root,'../build.json'),'utf8')).builds.tech;
  const api=readFileSync(join(root,'flock-api.mjs'),'utf8');
  assert.equal(createHash('sha256').update(api).digest('hex'),manifest.journal);
  let seen=0;
  function readWorker(){
    const fd=openSync(join(root,'dist/server/index.js'),'r');
    const hash=createHash('sha256');
    let head,tail;
    try{
      const {size}=fstatSync(fd),chunk=Buffer.alloc(128*1024);
      assert(size>chunk.length*2);
      for(let at=0;at<size;){
        const n=readSync(fd,chunk,0,Math.min(chunk.length,size-at),at);
        assert(n>0);
        hash.update(chunk.subarray(0,n));
        at+=n;
      }
      assert.equal(hash.digest('hex'),manifest.worker);
      assert.equal(readSync(fd,chunk,0,chunk.length,0),chunk.length);
      head=chunk.toString('utf8');
      assert.equal(readSync(fd,chunk,0,chunk.length,size-chunk.length),chunk.length);
      tail=chunk.toString('utf8');
    }finally{closeSync(fd)}
    const left='\nconst files = new Map([', right=']);\nexport default {';
    const start=head.indexOf(left),end=tail.lastIndexOf(right);
    assert(start>api.length&&end>0);
    assert(head.startsWith(api.replace('export async function flockAPI','async function flockAPI')));
    const before=head.slice(0,start),after=tail.slice(end+3);
    assert(before.includes("function journalRoute(method,path)"));
    assert(after.startsWith('\nexport default {')&&after.includes('flockAPI('));
    // process.exitCode ensures even a caught access fails the child.
    return before+'\nconst files=new Proxy({}, {get(){ process.exitCode=1; throw Error("Static request in an admission test"); }});'+after;
  }
  const handler=registerHooks({load(url,ctx,next){
    if(url!==label('dist/server/index.js'))return next(url,ctx);
    assert.equal(++seen,1);
    return {format:'module',source:readWorker(),shortCircuit:true};
  }});
  process.once('exit',()=>{handler.deregister();assert.equal(seen,1)});
}
