// Source process loss and recovery through two independent intake formats.
// One operator runs all roles here. Do not submit any private input files.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {tmpdir,networkInterfaces} from 'node:os';
import {openSync,readFileSync,closeSync,existsSync,mkdirSync,mkdtempDisposableSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {rawData,derivedData,produce,endpoint} from './custody-archive-fixture.mjs';
import {replies} from './custody-sample.mjs';
import {main as reference} from './custody-reference.mjs';
import {main as disk} from './custody-disk.mjs';
import {main as holder} from './custody-holder.mjs';
import {transferred} from './custody-check-book.mjs';

const here=f=>fileURLToPath(new URL(f,import.meta.url));
const fresh=()=>randomBytes(32).toString('hex');
const write=(p,data)=>writeFileSync(p,JSON.stringify(data),{flag:'wx',mode:0o600});
const tmp=()=>mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-source-'));
const mode=side=>side==='a'?'records':'held';

export async function capture(plan,port,stats,stop){
  const {work,style,kind,roles}=plan;
  const n=existsSync(work)?'resume':'start',folder=join(work,'ordinary');
  stats.single=style==='single';
  const child=spawn(process.execPath,[here('custody-source.mjs'),n,kind,style,roles,work,port],
    {env:{},timeout:480000,stdio:['ignore','pipe','pipe']});
  let out='',err='',stopped=false;
  child.stdout.on('data',x=>{out+=x});
  child.stderr.on('data',x=>{err+=x});
  if(stop)stats.observe=q=>{
    if(!stopped&&stop(q)){
      assert(!existsSync(folder));
      stopped=child.kill('SIGKILL');
      assert(stopped);
    }
  };
  const [code,signal]=await once(child,'close');
  if(stop){
    assert(stopped&&signal==='SIGKILL'&&!out&&!existsSync(folder),'expected interruption');
    return;
  }
  assert(code===0&&!err&&existsSync(folder),'recorder failed');
  const value=JSON.parse(out);
  assert.equal(value.ordinaryFiles,6);
  assert.equal(value.referenceAuthenticated,false);
  assert.equal(value.independentCustody,false);
  assert.equal(value.selectedNameRequested,false);
  assert.equal(readdirSync(folder).length,6);
  return value;
}

function isolated(who,request,refuse=false){
  // The launcher takes only private ordinary files or real pipes. Node's
  // stdio socket pairs are intentionally ineligible. Do not relax that test.
  const scratch=tmp();
  try{
    const input=join(scratch.path,'in'),output=join(scratch.path,'out');
    write(input,request);
    const r=openSync(input,'r');
    try{
      const w=openSync(output,'wx',0o600);
      try{
        const run=spawnSync('python3',['-I','-B',here('custody-room.py'),who.side,who.root,who.notes],
          {stdio:[r,w,'pipe'],timeout:360000});
        const bytes=readFileSync(output);
        if(refuse){assert(run.status===2&&!bytes.length);return}
        assert(run.status===0&&!run.stderr.length,'disconnected reader');
        return JSON.parse(bytes);
      }finally{closeSync(w)}
    }finally{closeSync(r)}
  }finally{scratch.remove()}
}

async function exercise(src,exe){
  const example=src.end===12,derived=src.derived===true;
  const kind=example?'example-paths':derived?'trial-paths':'trial-legacy-zero';
  const people=tmp(),round=fresh(),peopleList=[];
  try{
    for(const side of ['a','b']){
      const parent=join(people.path,side);
      const notes=join(parent,'private');
      mkdirSync(notes,{recursive:true,mode:0o700});
      const programs=join(parent,'roles');
      write(programs,src.roles);
      peopleList.push({side,parent,root:join(parent,'archive'),notes,programs});
    }
    const prepared=await (async()=>{
      const working=tmp();
      try{
        const witnessRoles=join(working.path,'outside');
        write(witnessRoles,src.roles);
        // Different endpoint and process roles. Same underlying lab data.
        const result=await endpoint(src.parts,new Map(),async(port,stats)=>{
          const fp=await reference(['reference',example?'example':'trial',round,witnessRoles,'-','--local',port]);
          assert.equal(stats.storage+stats.receipts,0);
          return fp.fingerprint;
        });
        const outputs=[];
        const processSources=async proofs=>{
          for(const who of peopleList){
            const a=who.side==='a',style=a?'block':'single';
            const work=join(working.path,who.side);
            const roles=work+'-programs';
            write(roles,src.roles);
            const args={work,kind,style,roles};
            const last=src.parts.blocks.get(src.end)[0].hash;
            const stop=q=>a?q.method==='eth_getProof'&&q.params[2]?.blockHash===last:
              q.method==='eth_getTransactionReceipt'&&q.params[0]===src.parts.blocks.get(example?10:20)[0].transactions[0];
            let previous;
            await endpoint(src.parts,proofs,(port,s)=>{
              previous=port;
              return capture(args,port,s,stop);
            });
            const report=await endpoint(src.parts,proofs,(port,s)=>{
              assert.notEqual(port,previous,'choose a different local port after restart');
              return capture(args,port,s);
            });
            assert.equal(report.blocks,src.end);
            assert.equal(report.scope,derived?'DERIVED_PRACTICE_ONLY':'LOCAL_SOURCE_EXPORT_ONLY');
            if(a)assert(report.fetched[0]===0&&report.fetched[1]>0,'saved proof reuse');
            outputs.push(report);
            who.inbox=join(work,'ordinary');
          }
        };
        if(example)await processSources(replies(src));
        else await produce(exe,working.path,src,processSources);
        // Every source listener is now closed. Recompute from the files alone.
        for(const who of peopleList){
          const {side,root,programs,inbox}=who;
          const style=mode(side);
          await assert.rejects(disk(['start',kind,style,round,fresh(),programs,inbox,root]));
          assert(!existsSync(root));
          if(!example&&!derived)await assert.rejects(disk(['start','trial-paths',style,round,result,programs,inbox,root]));
          const imported=await disk(['start',kind,style,round,result,programs,inbox,root]);
          assert(imported.networkRequests===0&&imported.recheckedFromDisk&&!imported.independentCustody);
          if(derived){
            assert.equal(imported.scope,'DERIVED_PRACTICE_ONLY');
            await assert.rejects(holder(['offer',side,kind,style,round,result,root]),/practice cannot answer/);
          }
          const saved=await holder(['backup-pin','solo',kind,style,round,result,root]);
          who.backup=saved.backupPin;
        }
        return {reference:result,outputs};
      }finally{working.remove()}
    })();
    const books=[];
    for(const who of peopleList){
      assert(!existsSync(who.inbox),'source media still present');
      const req={kind,round,reference:prepared.reference,backup:who.backup};
      const pick={op:'select',...req,name:example?'mist':'nightjar'};
      isolated(who,{...pick,backup:fresh()},true);
      isolated(who,{...pick,name:'absent'},true);
      const selected=isolated(who,pick);
      assert(selected.selected&&!selected.accounts&&!selected.posts&&!selected.peerChecked);
      const full=isolated(who,{op:'solo',...req});
      if(derived)assert.equal(full.scope,'DERIVED_PRACTICE_ONLY');
      assert.equal(full.accounts.length,2);
      assert.equal(full.posts.length,example?2:3);
      assert.deepEqual(transferred(full),selected.selected);
      books.push(full);
    }
    assert.deepEqual(books[0],books[1]);
    const t=transferred(books[0]),x=prepared.outputs[0];
    return {example:src.name,profile:kind,
      ...(derived?{derivedPracticeOnly:true,historicalWorldRoot:false,holderOffersRefused:2}:{}),sources:['block','single'],operators:1,
      blocks:x.blocks,views:x.views,receipts:x.receipts,reverted:x.reverted,names:x.names,posts:x.posts,
      changes:t.changes.length,storage:x.points,sourceProcessesStoppedMidRead:2,resumedFromNewPort:2,
      previousProofStageReused:true,ordinaryFilesPerSource:6,wrongOutsideValueRefused:2,
      selectedReads:2,absentNameRefused:2,changedBackupRefused:2,onlyOneArchiveMounted:true,
      selectedMatchesFullHistory:true,fundedTransferAndOriginalWriter:true,allAccountsAndPostsMatch:true,
      sourceMediaPresentAtRead:false,independentCustody:false,actualBuilderOutage:false,publicFinality:false};
  }finally{people.remove()}
}
async function main(){
  assert(process.platform==='linux'&&Object.keys(networkInterfaces()).every(s=>s==='lo'));
  const [op,exe,...paths]=process.argv.slice(2);
  assert(op==='example'&&!exe||op==='local'&&exe&&paths.length===2||
    op==='derived'&&exe&&paths.length===1);
  const reports=[];
  for(const name of op==='example'?['example']:['first','second']){
    const data=op==='derived'?derivedData(name,paths[0]):rawData(name,...paths);
    reports.push(await exercise(data,exe&&resolve(exe)));
  }
  console.log(JSON.stringify(reports,null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===here('custody-source-check.mjs'))main().catch(()=>{console.error('INCOMPLETE. Check Linux namespace, local files, tools and the first refusal.');process.exitCode=2});
