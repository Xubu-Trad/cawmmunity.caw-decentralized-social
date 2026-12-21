// node --test custody-disk.test.mjs. No running RPC, network, or secret.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempDisposableSync,readFileSync,renameSync,symlinkSync,
  linkSync,writeFileSync,chmodSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {rawData} from './custody-archive-fixture.mjs';
import {sample,replies} from './custody-sample.mjs';
import {main as disk} from './custody-disk.mjs';
import {main as holder} from './custody-holder.mjs';

const row=x=>JSON.stringify(x)+'\n';
const pack=rows=>rows.map((result,i)=>row({id:900+i,result,jsonrpc:'2.0'})).join('');
const write=(p,v)=>writeFileSync(p,v,{mode:0o600});
const newPin=()=>randomBytes(32).toString('hex');

function setup(t){
  const dir=mkdtempDisposableSync(join(realpathSync(tmpdir()),'disk-'));
  t.after(()=>dir.remove());
  const base=dir.path,inbox=join(base,'in'),source=rawData('example');
  const programs=join(base,'roles'),round=newPin();
  mkdirSync(inbox,{mode:0o700});
  write(programs,row(source.roles));
  write(join(inbox,'chain-id.json'),pack(['0xaa36a7']));
  for(const [i,key] of ['blocks','receipts','proofs'].entries())
    write(join(inbox,key+'.ndjson'),source.raw[i]);
  const answer=replies(source);
  return {base,inbox,source,programs,round,answer};
}
async function open(t){
  const obj=setup(t);
  const {fingerprint}=await sample(['observer',obj.round]);
  const run=(op,mode='records',dest=join(obj.base,mode),fp=fingerprint)=>
    disk([op,'example-paths',mode,obj.round,fp,obj.programs,obj.inbox,...op==='questions'?[]:[dest]]);
  return {...obj,fp:fingerprint,run};
}
async function answer(plan,ctx,hold=false){
  let skipped=false;
  for(const {height,requests} of plan.next){
    const results=[];
    for(const req of requests){
      assert.equal(req.method,'eth_getProof');
      assert.equal(req.params.length,3);
      const [address,keys,at]=req.params;
      assert.ok(ctx.source.roles.some(([addr])=>addr===address));
      assert.deepEqual(at,{blockHash:ctx.source.parts.blocks.get(height)[0].hash,requireCanonical:true});
      assert.ok(keys.length>=1&&keys.length<=16&&keys.every(k=>/^0x[0-9a-f]{64}$/.test(k)));
      if(hold&&!skipped){skipped=true;continue}
      results.push((await ctx.answer.get(at.blockHash)(req)).result);
    }
    const path=join(ctx.inbox,'slots-'+height+'.ndjson');
    if(results.length)write(path,(existsSync(path)?readFileSync(path,'utf8'):'')+pack(results.reverse()));
  }
}
async function supplied(t){
  const ctx=await open(t);
  for(let i=0;i<2;i++){
    const q=await ctx.run('questions');
    if(q.readyToImport)break;
    await answer(q,ctx);
  }
  assert.equal((await ctx.run('questions')).readyToImport,true);
  return ctx;
}

test('shuffled replies, repair one withheld reply, interrupted import, two solo recoveries after loss of source',async t=>{
  const ctx=await open(t);
  const {base,inbox,round,fp,run}=ctx;
  const first=await run('questions');
  assert.equal(first.next.length,2);
  assert.equal(first.independentCustody,false);
  assert.equal(first.networkRequests,0);
  await answer(first,ctx,true);
  await assert.rejects(run('start'));
  assert.ok(!existsSync(join(base,'records')));
  const repair=await run('questions');
  assert.equal(repair.next[0].requests.length,1);
  await answer(repair,ctx);
  const last=await run('questions');
  if(!last.readyToImport)await answer(last,ctx);
  assert.equal((await run('questions')).readyToImport,true);
  const backups=[];
  for(const mode of ['records','held']){
    const root=join(base,mode);
    const report=await run('start',mode);
    assert.equal(report.offline,true);
    assert.equal(report.networkRequests,0);
    assert.equal(report.receipts,17);
    assert.equal(report.sourceAuthenticationProved,false);
    await assert.rejects(run('start',mode));
    await assert.rejects(run('resume',mode));
    const aside=join(base,'aside-'+mode);
    renameSync(join(root,'.complete'),aside);
    renameSync(join(root,'paths-12.json'),aside+'-storage');
    const args=['solo','example-paths',mode,round,fp,root];
    await assert.rejects(holder(['backup-pin',...args]));
    await run('resume',mode);
    assert.deepEqual(readFileSync(aside),readFileSync(join(root,'.complete')));
    const pin=(await holder(['backup-pin',...args])).backupPin;
    backups.push({pin,args});
  }
  renameSync(inbox,join(base,'gone'));
  renameSync(ctx.programs,join(base,'no-programs'));
  const books=[];
  for(const {args,pin} of backups){
    await assert.rejects(holder(['restore-alone',...args,newPin()]));
    const book=await holder(['restore-alone',...args,pin]);
    assert.equal(book.accounts.length,2);
    assert.equal(book.posts.length,2);
    assert.equal(book.preOutageCustodyProved,false);
    books.push(book);
  }
  assert.deepEqual(books[0],books[1]);
  assert.notEqual(backups[0].pin,backups[1].pin);
});

test('refuse different reference, network, receipt gaps, extra proof rows, links and altered history',async t=>{
  const {base,run,inbox}=await supplied(t);
  const rejected=async(name,change)=>{
    const dest=join(inbox,name),original=readFileSync(dest,'utf8');
    write(dest,change(original));
    await assert.rejects(run('start'));
    assert.ok(!existsSync(join(base,'records')));
    write(dest,original);
  };
  await assert.rejects(run('questions','records',null,newPin()));
  await rejected('chain-id.json',()=>row('0x1'));
  await rejected('receipts.ndjson',s=>s.slice(s.indexOf('\n')+1));
  await rejected('receipts.ndjson',s=>'[]\n'+s.slice(s.indexOf('\n')+1));
  await rejected('blocks.ndjson',s=>s+s.split('\n')[0]+'\n');
  await rejected('slots-11.ndjson',s=>s+s.split('\n')[0]+'\n');
  await rejected('slots-12.ndjson',s=>s.replace('{"id":','{"id":55,"id":'));
  await rejected('slots-11.ndjson',s=>s.replace(/"value":"0x[a-f0-9]+"/,'"value":"0xffff1234"'));
  await rejected('slots-11.ndjson',()=>readFileSync(join(inbox,'slots-12.ndjson'),'utf8'));
  const p=join(inbox,'proofs.ndjson'),alt=join(base,'private');
  chmodSync(p,0o644);
  await assert.rejects(run('questions'));
  chmodSync(p,0o600);
  renameSync(p,alt);symlinkSync(alt,p);
  await assert.rejects(run('questions'));
  renameSync(p,alt+'-link');linkSync(alt,p);
  await assert.rejects(run('questions'));
});

test('no archive-selected URL, executable or silent downgrade, CLI failures are redacted',async t=>{
  const {base,inbox,run,round,programs,fp}=await open(t);
  await assert.rejects(disk(['start','trial-paths','records',round,fp,programs,inbox,join(base,'out')]));
  await assert.rejects(run('start','records',join(inbox,'sub')));
  write(join(inbox,'config.json'),row({url:'http://127.0.0.1:9',executable:'forbidden'}));
  await assert.rejects(run('questions'));
  const cli=fileURLToPath(new URL('./custody-disk.mjs',import.meta.url));
  const res=spawnSync(process.execPath,[cli,'questions','example-paths','records',round,fp,programs,inbox],{encoding:'utf8'});
  assert.equal(res.status,2);
  assert.equal(res.stdout,'');
  assert.match(res.stderr,/^INCOMPLETE\./);
  assert.ok(![fp,round,base,'forbidden'].some(key=>res.stderr.includes(key)));
});
