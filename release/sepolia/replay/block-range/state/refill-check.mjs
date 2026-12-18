// Stop both fixture processes before the final read. The only name input
// is sent to a fresh reader on stdin. No raw requests or replies are logged.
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

async function run(x,compact){
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-reopen-'));
  try{
    const cwd=temp.path,rolesFile=join(cwd,'roles.json'),cache=join(cwd,'replies');
    const {pins,roles,frame}=x;
    writeFileSync(rolesFile,JSON.stringify(roles),{mode:0o600});
    const {point,end,tip,binding,name}=pins;
    const args=[cache,compact?'compact':'start',String(point),String(end),tip,binding,rolesFile];
    async function read(mode,expected,...urls){
      const proc=launch(process.execPath,[program,mode,...args,...urls],cwd);
      const data=[];
      proc.stdout.on('data',b=>data.push(b));
      const done=once(proc,'close');
      proc.stdin.end(name+'\n');
      const [code]=await done;
      assert.equal(code,expected,mode);
      const out=Buffer.concat(data);
      if(expected!==0)assert.equal(out.length,0);
      return out;
    }
    const [,headers,nodes,entries]=JSON.parse(frame);
    const list=blocks.filter(row=>Number(row.number)>=point&&Number(row.number)<=end).map(row=>structuredClone(row));
    assert.equal(headers.length,list.length);
    // The extra unstaked case has its own state root and terminal header.
    // No execution, body inclusion or receipt claim is made for any fixture.
    for(const row of list)if(Number(row.number)===end){
      row.hash=tip;
      row.stateRoot=headers.at(-1)[3];
    }
    const selected=list.find(h=>Number(h.number)===point);
    assert(selected);
    // The first server has no storage entries at all. Even though the
    // attempt fails, all the independently checked headers are durable.
    await serving(cwd,{blocks:list},url=>read('--collect',2,url));
    assert.equal(readdirSync(cache).filter(x=>x.startsWith('header-')).length,list.length);
    assert(!readdirSync(cache).some(x=>x.startsWith('storage-')));
    await read('--offline',2);
    // No addresses, role order, precomputed storage proofs, data from the
    // request planner, expected balances, or plain-text names go to Go.
    const input={header:selected,nodes,tables:entries.map(entry=>entry[2])};
    const report=JSON.parse(await serving(cwd,input,url=>read('--collect',0,url)));
    assert.equal(report.reopenedFromDisk,true);
    assert.equal(report.disk,list.length);
    assert.equal(report.network[0].accepted,report.records);
    assert.equal(report.network[0].invalid+report.network[0].unavailable,0);
    const view=JSON.parse(await read('--offline',0));
    const packed=await read('--pack',0);
    const parts=split(frame);
    const expected=fromTables([parts.headers,parts.state],pins);
    assert.deepEqual(chooseFields(view),chooseFields(expected));
    assert.deepEqual(fromProofs([parts.headers],roles,[packed],pins),view);
    assert.equal(view.checkedPublications,0);
    assert.equal(view.status,'INCOMPLETE_HISTORY');
    return {strategy:args[1],headersOnDisk:report.disk,rounds:report.rounds,proofResponses:report.records,
      slots:report.paths,bytes:packed.length,missingStateRejected:true,offlineMatched:true};
  }finally{temp.remove()}
}

const rows=[];
for(const example of examples()){
  for(const small of [false,true])rows.push(await run(example,small));
}
console.log(JSON.stringify({
  scope:'INVENTED_GETH_TRIE_FIXTURE',sameOperator:true,independentArchiveCustody:'NOT_RUN',
  checkpointIndependentlyAuthenticated:false,completeHistory:false,status:'INCOMPLETE_HISTORY',
  freshReaders:true,allSourcesStoppedForFinalRead:true,rows
},null,2));
