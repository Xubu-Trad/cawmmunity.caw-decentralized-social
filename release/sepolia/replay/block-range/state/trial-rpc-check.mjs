// Local interoperability measurement. The witness sources see only a
// selected block, trie nodes and incomplete hashed storage tables. No
// transaction bodies, names, publication texts or expected account views.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFileSync,mkdtempDisposableSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {read} from '../../../observer/transport.mjs';
import {input} from './state.mjs';
import {unbonded} from './compact-check.mjs';
import {fromTables} from './account.mjs';
import {split} from './pieces.mjs';
import {compare} from './compare.mjs';

const local=path=>fileURLToPath(new URL(path,import.meta.url));
const rows=b=>b.length?b.toString('utf8').trimEnd().split('\n').map(s=>JSON.parse(s)):[];
const encode=items=>Buffer.from(items.map(item=>JSON.stringify(item)+'\n').join(''));
const readJSON=path=>JSON.parse(input(path));
function spawnTest(cmd,args,cwd){
  const child=spawn(cmd,args,{stdio:['pipe','pipe','pipe'],cwd,timeout:150000,windowsHide:true});
  child.stderr.resume();
  child.stdin.on('error',()=>{});
  return child;
}
async function withArchive(program,dir,data,job){
  const child=spawnTest(program,['--local-zero-v1'],dir);
  const end=once(child,'close');
  try{
    child.stdin.end(JSON.stringify(data));
    const origin=await Promise.race([once(child.stdout,'data').then(([b])=>b.toString().trim()),
      end.then(()=>{throw Error('Archive failed to open')})]);
    assert(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin));
    await job(async request=>{
      assert.equal(request.method,'eth_getProof');
      const reply=await read(origin,request);
      assert.equal(reply.id,request.id);
      return reply;
    });
  }finally{
    if(child.exitCode===null)child.kill();
    await end;
  }
}

async function measure(program,frame,pins,blocks,names,compact){
  const {point,end,tip,binding}=pins;
  const [,headers,nodes,tables]=JSON.parse(frame);
  const roles=tables.map(row=>row.slice(0,2));
  const chosen=blocks.filter(h=>Number(h.number)>=point&&Number(h.number)<=end);
  assert.equal(chosen.length,headers.length);
  const header=chosen.find(h=>Number(h.number)===point);
  assert(header);
  // Programs are absent from the server input. It receives no slot map.
  const archive=indices=>({header,nodes,tables:indices.map(i=>tables[i][2])});
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-trial-rpc-'));
  try{
    const dir=temp.path;
    const write=(key,b)=>{writeFileSync(join(dir,key),b,{flag:'wx',mode:0o600});return key};
    write('roles',JSON.stringify(roles));
    write('headers',encode(chosen));
    const params=[String(point),String(end),tip,binding,'roles'];
    const sets=names.map(name=>({name,files:[],raw:[],rounds:0,keys:0,calls:0}));
    async function cli(file,mode,params,name,expected=0){
      const proc=spawnTest(process.execPath,[local(file),mode,...params],dir);
      const end=once(proc,'close'),chunks=[];
      proc.stdout.on('data',c=>chunks.push(c));
      proc.stdin.end(name?name+'\n':undefined);
      const [code]=await end;
      const bytes=Buffer.concat(chunks);
      assert.equal(code,expected,mode);
      if(expected)assert.equal(bytes.length,0);
      return bytes;
    }
    const ask=async s=>rows(s.files.length?
      await cli('plan.mjs','trial-repair',[...params,...s.files,'--','headers'],s.name):
      await cli('plan.mjs',compact?'compact':'start',[...params,'headers'],s.name));
    const result=(s,mode,files,expected=0)=>
      cli('account.mjs',mode,[...params,...files,'--','headers'],s.name,expected);
    async function save(s,requests,replies){
      assert(requests.length>0&&s.rounds<4);
      s.rounds++;
      s.keys+=requests.reduce((sum,r)=>sum+r.params[1].length,0);
      s.calls+=requests.length;
      const id='part-'+sets.indexOf(s)+'-'+s.rounds;
      const questions=write(id+'.ask',encode(requests));
      const responses=write(id+'.answer',encode(replies.reverse()));
      s.raw.push(responses);
      const converted=await cli('trial-rpc.mjs','--local-zero-v1',[...params,questions,responses,'--','headers']);
      s.files.push(write(id+'.verified',converted));
    }
    // The first process physically lacks the registry storage table.
    await withArchive(program,dir,archive([0,2,3]),async rpc=>{
      for(const s of sets){
        const reqs=await ask(s);
        assert.equal(reqs.length,4);
        const kept=[],replies=[];
        for(const req of reqs){
          if(req.params[0]===roles[1][0]){
            await assert.rejects(rpc(req),/Provider returned 400/);
            s.omitted=req.params;
          }else{
            replies.push(await rpc(req));kept.push(req);
          }
        }
        assert(s.omitted);
        await save(s,kept,replies);
      }
    });
    for(const s of sets){
      await result(s,'trial-paths',s.files,1);
      const gap=await ask(s);
      assert.equal(gap.length,1);
      assert.deepEqual(gap[0].params,s.omitted);
      s.gap=gap;
    }
    // Only the missing registry and any additional proved reward paths
    // can be obtained from this second process. No overlap in uptime.
    await withArchive(program,dir,archive([1,2]),async rpc=>{
      for(const s of sets){
        let questions=s.gap;
        while(questions.length){
          assert(s.rounds<4);
          const replies=[];
          for(const req of questions){
            if(s.rounds>=2)assert.equal(req.params[0],roles[2][0]);
            replies.push(await rpc(req));
          }
          await save(s,questions,replies);
          questions=await ask(s);
        }
      }
    });
    // Both archives have exited. A completely new CLI process receives
    // only the private per-name proof files, headers, role order and pins.
    const outputs=[];
    for(const s of sets){
      await result(s,'proofs',s.raw,1);
      await result(s,'proofs',s.files,1);
      const got=JSON.parse(await result(s,'trial-paths',s.files));
      assert.equal(got.status,'INCOMPLETE_HISTORY');
      assert.equal(got.source,'TRIAL_PATHS');
      assert.equal(got.checkedPublications,0);
      assert(got.trialZeroRecords>0);
      assert(!got.signingAuthorityRecovered&&!got.operatorIndependenceProved);
      const expected=fromTables([encode(chosen),split(frame).state],{...pins,name:s.name});
      for(const key of ['account','pool','walletNonce','walletTokens'])assert.deepEqual(got[key],expected[key]);
      outputs.push({rounds:s.rounds,queriesAnswered:s.calls,keys:s.keys,missingRegistryKeys:s.omitted[1].length,
        retainedLeaves:got.trialZeroRecords,refusedMissingRegistry:true,ordinaryRejectedRawAndTagged:true,
        checkedOffline:true,matchedCompleteStorage:true});
    }
    return {point,headers:chosen.length,strategy:compact?'compact':'start',views:outputs};
  }finally{temp.remove()}
}
async function test(args){
  const [binary,mode,bindingFile,before,after,headerFile,execution,control]=args;
  const program=resolve(binary);
  assert(!process.execArgv.includes('--use-env-proxy')&&process.env.NODE_USE_ENV_PROXY!=='1'&&
    !process.env.NODE_OPTIONS?.includes('--use-env-proxy'));
  const tests=[];
  if(mode==='example'){
    assert.equal(args.length,2);
    const x=unbonded({retainZero:true});
    const header=rows(input(local('../logbook/example/blocks.ndjson'))).find(h=>Number(h.number)===x.pins.point);
    header.hash=x.pins.tip;header.stateRoot=JSON.parse(x.frame)[1][0][3];
    tests.push({frame:x.frame,pins:x.pins,blocks:[header],names:[x.pins.name]});
  }else{
    assert.equal(mode,'held-local-trial');
    assert.equal(args.length,8);
    const tip=readJSON(control).terminalHash,binding=input(bindingFile).toString('ascii').trim();
    const blocks=rows(input(headerFile));
    for(const point of [97,170]){
      const file=point===97?before:after;
      const match=compare(file,point,170,tip,binding,execution,control);
      assert(match.allFieldsAgreed);
      const names=Object.keys(readJSON(execution).views.find(v=>v.height===point).names);
      assert.equal(names.length,match.matchedNames);
      tests.push({frame:input(file),pins:{point,end:170,tip,binding},blocks,names});
    }
  }
  const records=[];
  for(const {frame,pins,blocks,names} of tests){
    for(const compact of [false,true])records.push(await measure(program,frame,pins,blocks,names,compact));
  }
  return {scope:mode==='example'?'INVENTED_RETAINED_ZERO':'LOCAL_TRIAL_RETAINED_ZERO',sameOperator:true,
    comparedWithEarlierExecution:mode==='held-local-trial',separateCustody:'NOT_RUN',
    status:'INCOMPLETE_HISTORY',tipIndependentlyAuthenticated:false,builderContacted:false,
    archiveProcessesOverlap:false,allSourcesStoppedBeforeFinalRead:true,records};
}
try{console.log(JSON.stringify(await test(process.argv.slice(2)),null,2))}
catch{console.error('INCOMPLETE. Check the local test executable, trial records, path format and earlier execution controls.');process.exitCode=1}
