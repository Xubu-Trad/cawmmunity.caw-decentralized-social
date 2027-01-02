import assert from 'node:assert/strict';
import test from 'node:test';
import {refusedByCommittee,refusedByExecution,refusedByReader,refusedByRoster,refusedByNative} from './reader-failure.mjs';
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
  assert.deepEqual(good,{library:true,go:true,execution:true,consensus:true,roster:true,native:true,
    ready:true,testsRun:0,proofAccepted:false});
  const calls=[];
  assert(!review(absent,ok).ready);
  const stop=review(ok,(cwd,args)=>{calls.push(args[0]);return false});
  assert.deepEqual(calls,['version']);
  assert(!stop.go&&!stop.execution&&!stop.consensus&&!stop.roster&&!stop.native&&!stop.ready);
  for(const missing of ['../geth/','../onboard/chain/']){
    const limited=review(ok,(cwd,args)=>{
      if(cwd===missing)throw Error('no local modules');
      return args[0]==='version'||args.includes('-mod=readonly');
    });
    assert(!limited.ready&&limited.go&&!limited.proofAccepted&&limited.testsRun===0);
    assert.equal(limited.execution,missing!=='../geth/');
    assert.equal(limited.consensus,missing!=='../onboard/chain/');
    assert.equal(limited.roster,limited.consensus);
    assert.equal(limited.native,limited.consensus);
  }
});

test('each auxiliary Geth build is mandatory and cannot substitute for an expected reader refusal',()=>{
  const targets=['../../corroborate/origin/roster/verify.go','../../corroborate/origin/native/derive.go'];
  const checks=[refusedByRoster,refusedByNative];
  const cases=[code('INCOMPLETE. Check retained committee evidence.'),code('INCOMPLETE. No header comparison.')];
  for(const [i,t] of targets.entries()){
    const calls=[];
    const result=review(()=>true,(dir,argv)=>{
      if(argv.at(-1)!==t)return true;
      calls.push([dir,argv]);
      return false;
    });
    assert.deepEqual(calls,[['../onboard/chain/',['build','-mod=readonly','-o','/dev/null',t]]]);
    assert(result.library&&result.go&&result.execution&&result.consensus);
    assert.equal(result.roster,i!==0);
    assert.equal(result.native,i!==1);
    assert(!result.ready&&!result.proofAccepted&&result.testsRun===0);
    const a=cases[i],refused=checks[i];
    assert(refused(a));
    for(const other of [cases[1-i],undefined,code('build failed'),{...a,error:new Error('ENOENT')},
      {...a,status:null},{...a,signal:'SIGKILL'},{...a,stdout:Buffer.from('output')},
      {...a,stderr:Buffer.concat([a.stderr,Buffer.from('warning')])}])assert(!refused(other));
  }
});
