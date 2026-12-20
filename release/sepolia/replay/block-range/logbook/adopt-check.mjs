// Cross-process recovery from mismatched, nonoverlapping ordinary proof sets.
// Only the parent uses the full invented fixture. No listener or live data.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdtempDisposableSync,readFileSync,readdirSync,unlinkSync,watch} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sample,seed,put,encode} from './adopt-fixture.mjs';
import {recover,selected,flags} from './recover.mjs';

const extended=process.argv.length===4&&process.argv[2]==='--extended';
assert(process.platform==='linux'&&(process.argv.length===2||extended));
const fixture=sample(extended?resolve(process.argv[3]):null);
const {points,...base}=fixture.options;
const control=recover(fixture.files,fixture.options);
const path=relative=>fileURLToPath(new URL(relative,import.meta.url));
const read=path('./gather.mjs'),receive=path('./adopt.mjs');
const disposable=()=>mkdtempDisposableSync(join(tmpdir(),'caw-archivist-'));
const names=['mist','fern'];
const run=(args,{input='',success=true}={})=>{
  const p=spawnSync(process.execPath,args,{env:{},encoding:'utf8',timeout:45000,input});
  assert(!p.error&&!p.signal);
  if(!success){
    assert.equal(p.status,2);assert.equal(p.stdout,'');assert.match(p.stderr,/^INCOMPLETE/);
    assert(!/mist|fern|0x|caw-archivist-/.test(p.stderr));
    return;
  }
  assert.equal(p.status,0);
  return p.stdout;
};
const erase=folder=>{
  // Only the fixture's private staging files, never a user-supplied path.
  assert(folder.includes('/caw-archivist-')&&folder.startsWith(tmpdir()+'/'));
  for(const k of readdirSync(folder)){
    if(/^storage-[a-f0-9]{64}\.json$/.test(k))unlinkSync(join(folder,k));
  }
};

async function stopDuringInstall(args,dir){
  // Observe a newly linked file, then interrupt only the disposable child.
  const events=watch(dir);
  let stopped=false;
  const proc=spawn(process.execPath,args,{env:{},stdio:['ignore','pipe','pipe'],timeout:45000});
  const exited=once(proc,'close');
  let out=0;proc.stdout.on('data',b=>out+=b.length);
  proc.stderr.resume();
  events.on('change',(_event,name)=>{
    if(!stopped&&/^storage-[a-f0-9]{64}\.json$/.test(name)&&existsSync(join(dir,name))){
      stopped=proc.kill('SIGKILL');
    }
  });
  try{
    const [code,signal]=await exited;
    assert(stopped&&code===null&&signal==='SIGKILL'&&!out);
    assert(readdirSync(dir).some(k=>k.startsWith('storage-')));
  }finally{events.close()}
}

async function exercise(point,side,earlier){
  const sources=disposable(),local=disposable();
  try{
    const dest=join(local.path,'received'),roles=join(local.path,'pinned');
    put(roles,encode([base.roles]));
    const args=[String(point),String(base.end),base.tip,base.binding,roles];
    const joiner=(logs,sets)=>[receive,'--join',dest,...args,...logs,'--',...sets];
    const plan=()=>run([receive,'--plan',dest,...args]).trim().split('\n').map(x=>JSON.parse(x));
    const logs=join(dest,'history'),pieces=join(dest,'parts-'+point),proofs=join(dest,'proofs-'+point);
    const {paths,location,rows}=await seed(sources.path,fixture,point);
    const first=paths[side],other=paths[1-side];
    const partial={success:false};
    const checkName=(name,cursor=[])=>[read,'--read',...args,logs,'--',proofs,...cursor];
    run(joiner([location],[]),partial);
    const opening=plan();
    const runFirst=joiner([],[first]);
    await stopDuringInstall(runFirst,pieces);
    run(checkName(),{input:names[0]+'\n',success:false});
    run(runFirst,partial);
    const wanted=plan();
    const known=new Set(readFileSync(first,'utf8').trim().split('\n').flatMap(x=>{
      const r=JSON.parse(x).result;
      return r.storageProof.map(p=>r.address+p.key);
    }));
    const missing=wanted.flatMap(q=>q.params[1].map(key=>q.params[0]+key));
    const expected=opening.flatMap(q=>q.params[1].map(key=>q.params[0]+key)).filter(k=>!known.has(k));
    assert.deepEqual(missing,expected);
    assert(missing.length>0&&!missing.some(k=>known.has(k)));
    // Destroy the original source copy and the first proof file. The second
    // holder's file is supplied alone. It contains no duplicate of the first.
    const remaining=join(local.path,'separate.jsonl');
    put(remaining,readFileSync(other));
    sources.remove();
    assert(!existsSync(first)&&!existsSync(other)&&!existsSync(location));
    const handoff=JSON.parse(run(joiner([],[remaining])));
    assert.equal(handoff.verifiedSlots,24);assert.equal(handoff.reopenedPackets,5);
    assert.equal(handoff.independentCustody,false);
    unlinkSync(remaining);
    // With both source sets unavailable, remove the materialized requests.
    // Reconstruct them again, this time from the locally verified pieces.
    erase(proofs);
    run(checkName(),{input:names[1]+'\n',success:false});
    const replay=JSON.parse(run(joiner([],[])));
    assert.equal(replay.absorbedSlots,0);
    assert.deepEqual({...replay,absorbedSlots:handoff.absorbedSlots},handoff);
    erase(pieces);
    const next=[];
    for(const [i,name] of names.entries()){
      const cursor=join(local.path,'cursor-'+i);
      if(earlier.length)put(cursor,encode([earlier[i].account.position.cursor]));
      const v=JSON.parse(run(checkName(name,earlier.length?['--',cursor]:[]),{input:name+'\n'}));
      const anchor=selected(control,point,name);
      assert.deepEqual(v.account.account,anchor.account);
      assert.deepEqual(v.account.pool,anchor.pool);
      assert.equal(v.account.walletTokens,anchor.walletTokens);
      assert.equal(v.account.position.state,earlier.length?'ADVANCED':'FIRST_VIEW');
      assert.equal(v.choiceSent,false);
      assert.equal(v.audit.checkedSlots,handoff.verifiedSlots);
      assert.equal(v.person.holderAtView,anchor.account.owner);
      if(extended){
        const n=point-11;
        const full=BigInt([12000,12000,9500,17000][n])*10n**18n;
        assert.equal(v.account.walletTokens,String(full));
        assert.equal(v.account.proof.walletNonceFromStorage,['1','1','3','4'][n]);
        assert.equal(BigInt(v.account.pool.escrow)+full,112000n*10n**18n);
      }
      next.push(v);
    }
    const mine=next[0].person.posts.filter(p=>p.token===next[0].person.token);
    assert.equal(mine.length,point>=13?2:1);
    const original=mine.at(-1);
    assert.equal(original.Body,'A light in the valley. 灯');
    if(earlier.length){
      const prior=earlier[0].person.posts.find(p=>p.ID===original.ID);
      assert.equal(original.Writer,prior.Writer);assert.equal(original.Epoch,'1');
      assert.notEqual(original.Writer,next[0].person.holderAtView);
    }
    if(point>=13){
      assert.equal(mine[0].Writer,next[0].person.holderAtView);
      assert.equal(mine[0].Epoch,'2');assert.equal(mine[0].Body,'The lantern has changed hands. 引き継ぐ灯');
    }
    return {next,report:{point,sourceOrder:side,initialRequests:opening.length,proofRecords:rows.length,
      firstSourceSlots:known.size,missingOpeningSlots:missing.length,askedTwice:0,
      slots:replay.verifiedSlots,readBackPackets:replay.reopenedPackets,names:next.length,
      interrupted:true,refusedPrivateReads:2,sourcesRemoved:true,reconstructedAfterLoss:true}};
  }finally{sources.remove();local.remove()}
}
const reports=[];
let previous=[];
for(const point of points){
  const a=await exercise(point,0,previous);
  const b=await exercise(point,1,previous);
  assert.deepEqual(a.next,b.next);
  previous=a.next;
  reports.push(a.report,b.report);
}
console.log(JSON.stringify({scope:'INVENTED_PRIVATE_OFFLINE_IMPORT',oneOperator:true,
  end:base.end,heights:points.length,combinations:reports.length,
  processInterruptions:reports.length,privateReads:reports.length*2,
  inputOrderChangedResult:false,writeEnabled:false,publicReleaseReady:false,...flags,reports},null,2));
