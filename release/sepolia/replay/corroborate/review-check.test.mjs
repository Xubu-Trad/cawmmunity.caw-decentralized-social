import assert from 'node:assert/strict';
import test from 'node:test';
import {refusedByCommittee,refusedByExecution,refusedByReader} from './reader-failure.mjs';
import {review} from './review-check.mjs';

const code=text=>({status:1,signal:null,stdout:Buffer.alloc(0),
  stderr:Buffer.from(text+'\nexit status 1\n')});

test('an unavailable reader cannot pass as a reader rejecting a packet',()=>{
  const a=code('Incomplete Sepolia committee chain');
  const b=code('INCOMPLETE. Check execution parent, history paths and headers.');
  assert(refusedByCommittee(a)&&refusedByExecution(b));
  assert(!refusedByCommittee(b)&&!refusedByExecution(a));
  for(const r of [a,b]){
    assert(refusedByReader(r));
    assert(refusedByReader(Object.assign(new Error('go run failed'),r)));
    for(const change of [
      {error:new Error('ENOENT')},{status:null},{status:0},{status:2},{signal:'SIGKILL'},
      {stdout:Buffer.from('{}')},{stderr:Buffer.alloc(0)},{stderr:Buffer.from('build failed')},
      {stderr:Buffer.concat([Buffer.from('warning\n'),r.stderr])},{stderr:r.stderr.toString()}
    ])assert(!refusedByReader({...r,...change}));
  }
  assert(!refusedByReader(new Error('spawnSync go ENOENT')));
  assert(!refusedByReader(undefined));
});

test('missing dependencies stay visible and neither result is proof acceptance',()=>{
  const ok=()=>true;
  const absent=()=>{throw Error('missing')};
  const good=review(ok,ok);
  assert.deepEqual(good,{library:true,go:true,execution:true,consensus:true,
    ready:true,testsRun:0,proofAccepted:false});
  const calls=[];
  assert(!review(absent,ok).ready);
  const stop=review(ok,(cwd,args)=>{calls.push(args[0]);return false});
  assert.deepEqual(calls,['version']);
  assert(!stop.go&&!stop.execution&&!stop.consensus&&!stop.ready);
  for(const missing of ['../geth/','../onboard/chain/']){
    const limited=review(ok,(cwd,args)=>{
      if(cwd===missing)throw Error('no local modules');
      return args[0]==='version'||args.includes('-mod=readonly');
    });
    assert(!limited.ready&&limited.go&&!limited.proofAccepted&&limited.testsRun===0);
    assert.equal(limited.execution,missing!=='../geth/');
    assert.equal(limited.consensus,missing!=='../onboard/chain/');
  }
});
