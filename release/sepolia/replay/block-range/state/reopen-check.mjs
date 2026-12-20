// Public invented inputs only. Two incomplete Geth-backed sources never
// receive a complete set of tables. Stop them before each new offline read.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,mkdtempDisposableSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {examples} from './combine-check.mjs';
import {split} from './pieces.mjs';
import {fromTables,fromProofs} from './account.mjs';

import {read} from '../../../observer/transport.mjs';
const receiver=fileURLToPath(new URL('./reopen.mjs',import.meta.url));
const program=fileURLToPath(new URL('./refill.mjs',import.meta.url));
const blockFile=new URL('../logbook/example/blocks.ndjson',import.meta.url);
const blocks=readFileSync(blockFile,'utf8').trim().split('\n').map(line=>JSON.parse(line));
const binary=resolve(process.argv[2]);
assert.equal(process.argv.length,3);
const chooseFields=data=>[data.account,data.pool,data.walletNonce,data.walletTokens];
function launch(command,args,cwd){
  const proc=spawn(command,args,{cwd,stdio:['pipe','pipe','pipe'],timeout:150000,windowsHide:true});
  proc.stderr.resume();
  proc.stdin.on('error',()=>{});
  return proc;
}
async function serving(dir,input,job){
  const proc=launch(binary,[],dir);
  const closed=once(proc,'close');
  try{
    proc.stdin.end(JSON.stringify(input));
    const endpoint=await Promise.race([once(proc.stdout,'data').then(([b])=>b.toString().trim()),
      closed.then(()=>{throw Error('Fixture failed to open')})]);
    assert(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(endpoint));
    return await job(endpoint);
  }finally{
    if(proc.exitCode===null)proc.kill();
    await closed;
  }
}

async function demonstrate(x,compact) {
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-donor-'));
  try{
    const {pins,roles,frame}=x;
    const {point,end,tip,binding,name}=pins;
    const cwd=temp.path,rolesPath=join(cwd,'roles.json');
    writeFileSync(rolesPath,JSON.stringify(roles),{mode:0o600});
    const params=[String(point),String(end),tip,binding,rolesPath];
    const dirs=[join(cwd,'left'),join(cwd,'right')];
    const [,headerRows,nodes,entries]=JSON.parse(frame);
    const selected=blocks.filter(r=>Number(r.number)>=point&&Number(r.number)<=end).map(r=>structuredClone(r));
    assert.equal(headerRows.length,selected.length);
    for(const row of selected)if(Number(row.number)===end){
      row.hash=tip;
      row.stateRoot=headerRows.at(-1)[3];
    }
    const header=selected.find(row=>Number(row.number)===point);
    assert(header&&entries.length===4);
    assert.deepEqual(entries.map(e=>e.slice(0,2)),roles);
    const sources=[[0,2],[1,3]].map(ids=>({header,nodes,tables:ids.map(i=>entries[i][2])}));
    async function run(script,args,expected=0){
      const p=launch(process.execPath,[script,...args],cwd);
      const chunks=[];
      p.stdout.on('data',chunk=>chunks.push(chunk));
      const exit=once(p,'close');
      p.stdin.end(name+'\n');
      const [status]=await exit;
      assert.equal(status,expected,args[0]);
      const out=Buffer.concat(chunks);
      if(expected)assert.equal(out.length,0);
      return out;
    }
    const ordinary=compact?'compact':'start';
    const inputs=[];
    for(const [i,dir] of dirs.entries()){
      const collect=url=>run(program,['--collect',dir,ordinary,...params,url],2);
      await serving(cwd,{blocks:selected},collect);
      assert.equal(readdirSync(dir).filter(k=>k.startsWith('header-')).length,selected.length);
      await serving(cwd,sources[i],collect);
      const retained=readdirSync(dir).filter(k=>k.startsWith('storage-')).length;
      assert(retained>0&&retained<4);
      inputs.push(retained);
      await run(receiver,['--read','repair',...params,dir],2);
    }
    const files=[];
    const ask=(mode,expected=0)=>run(receiver,[mode,'repair',...params,...dirs,
      ...(files.length?['--',...files]:[])],expected);
    let lookups=0;
    for(;;){
      const requestFile=await ask('--plan');
      if(!requestFile.length)break;
      assert(files.length<3);
      await ask('--read',2);
      await ask('--pack',2);
      const queries=requestFile.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
      // Only the pool's outstanding keys should be sent to the final
      // projector. It holds no registry, wallet or token storage table.
      assert(queries.length>0&&queries.length<=10);
      const donor={header,nodes,tables:[entries[2][2]]};
      const reply=await serving(cwd,donor,async endpoint=>{
        const out=[];
        for(const q of queries){
          assert.equal(q.method,'eth_getProof');
          assert.equal(q.params[0],roles[2][0]);
          assert.deepEqual(q.params[2],{blockHash:header.hash,requireCanonical:true});
          const r=await read(endpoint,q);
          assert.equal(r.id,q.id);
          assert(r.jsonrpc==='2.0'&&r.result&&!r.error);
          out.push(JSON.stringify(r.result)+'\n');
          lookups++;
        }
        return out.join('');
      });
      const file=join(cwd,'answer-'+files.length+'.ndjson');
      writeFileSync(file,reply,{mode:0o600});
      files.push(file);
    }
    // No listeners or builder process are needed at this point.
    const view=JSON.parse(await ask('--read'));
    const packed=await ask('--pack');
    const {headers,state}=split(frame);
    assert.deepEqual(chooseFields(view),chooseFields(fromTables([headers,state],pins)));
    assert.deepEqual(fromProofs([headers],roles,[packed],pins),view);
    assert.equal(view.status,'INCOMPLETE_HISTORY');
    assert.equal(view.checkedPublications,0);
    assert.equal(view.operatorIndependenceProved,false);
    assert.equal(view.tipAuthenticationEstablished,false);
    return {opening:ordinary,headersPerSide:selected.length,inputs,refusedIndividual:2,
      missingRounds:files.length,requests:lookups,bytes:packed.length,slots:view.checkedSlots,
      offlineVerified:true};
  } finally {temp.remove()}
}

try {
  const cases=[];
  for(const x of examples()){
    for(const compact of [false,true])cases.push(await demonstrate(x,compact));
  }
  assert.equal(cases.length,10);
  assert.equal(cases.filter(c=>!c.missingRounds).length,2);
  console.log(JSON.stringify({dataset:'INVENTED_GETH_TRIE_FIXTURE',sameOperator:true,
    independentCustody:'NOT_RUN',authenticatedTip:'NOT_RUN',status:'INCOMPLETE_HISTORY',
    checkedPublications:0,sourcesStoppedForFinalRead:true,cases},null,2));
}catch{
  console.error('INCOMPLETE. Check local Go fixture and POSIX temporary directory.');
  process.exitCode=1;
}
