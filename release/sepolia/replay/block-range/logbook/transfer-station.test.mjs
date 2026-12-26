// Run inside a network namespace with loopback only. Each subprocess is a
// clean start. The state listener knows only account/storage proofs. The
// listener goes away before either holder reopens or selects an account.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,mkdtempDisposableSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {successive} from './photo-example.mjs';
import {bytes,digest,put,names} from './range-reader.mjs';

async function run(args,input='',ok=true,program='transfer-station.mjs'){
  const child=spawn(process.execPath,[program,...args],
    {cwd:new URL('.',import.meta.url),stdio:['pipe','pipe','pipe']});
  const done=once(child,'close');
  let out='',err='';
  child.stdout.setEncoding('utf8').on('data',s=>out+=s);
  child.stderr.setEncoding('utf8').on('data',s=>err+=s);
  child.stdin.end(input);
  const [code]=await done;
  assert.equal(code,ok?0:2,args[0]+' '+err);
  assert.doesNotMatch(out+err,/mist|fern|0x[a-f\d]{40}|[a-f\d]{64}/i);
  if(!ok){assert.match(err,/^INCOMPLETE\./);assert.equal(out,'');return}
  assert.equal(err,'');
  return JSON.parse(out);
}

const rows=b=>b.toString().trim().split('\n').map(l=>JSON.parse(l));
const tip=t=>rows(t.held[1]).at(-1).hash;
const kind=n=>'slots-'+n+'.ndjson';
function stationSource(points,cut){
  const requests=[],bad=[];
  const source=createServer(async(req,res)=>{
    let body='';
    for await(const part of req)body+=part;
    try{
      assert.equal(req.method,'POST');
      assert.equal(req.url,'/');
      assert.doesNotMatch(body,/mist|fern/i);
      const {jsonrpc,method,id,params}=JSON.parse(body);
      assert.deepEqual(JSON.parse(body),{jsonrpc:'2.0',method:'eth_getProof',id,params});
      assert.equal(jsonrpc,'2.0');
      const [account,keys,at]=params,x=points.get(at.blockHash);
      assert.ok(x);
      assert.deepEqual(params,[account,keys,{blockHash:tip(x),requireCanonical:true}]);
      const proof=rows(x.held[4]).find(a=>a.address===account&&
        a.storageProof.map(s=>s.key).sort().join(',')===[...keys].sort().join(','));
      assert.ok(proof,'only planned proof sets');
      requests.push([x.settings.end,...keys]);
      if(x.settings.end===cut){res.writeHead(503);res.end();return}
      res.writeHead(200,{'content-type':'application/json','connection':'close'});
      res.end(JSON.stringify({jsonrpc,id,result:proof}));
    }catch(e){bad.push(e);res.writeHead(400);res.end()}
  });
  return {requests,source,bad};
}
async function service(points,cut,use){
  const {source,requests,bad}=stationSource(points,cut);
  source.listen(0,'127.0.0.1');
  await once(source,'listening');
  try{await use(String(source.address().port))}
  finally{await new Promise(r=>source.close(r))}
  if(bad.length)throw bad[0];
  return requests;
}

async function drill(root){
  const path=a=>join(root,a);
  const save=(key,b)=>{put(path(key),Buffer.isBuffer(b)?b:Buffer.from(b+'\n'));return path(key)};
  const dir=key=>{mkdirSync(path(key),{mode:0o700});return path(key)};
  const seq=[11,12,14].map(n=>successive(n)),last=seq.at(-1);
  const stops=seq.slice(0,-1),points=new Map(stops.map(x=>[tip(x),x]));
  function observer(x){
    const {settings:{end:n},held,round,reference}=x;
    const folder=dir('observer'+n);
    const val=digest(['caw/local-watch/1',reference,bytes(held[1]),bytes(held[3])]);
    put(join(folder,'headers.ndjson'),held[1]);put(join(folder,'programs.ndjson'),held[3]);
    put(join(folder,'watch.pin'),Buffer.from(val+'\n'));
    return [String(n),save('tip'+n,tip(x).slice(2)),save('round'+n,round),folder,
      save('reference'+n,reference),save('seal'+n,val)];
  }
  const card=path('agree');
  await run(['witness',save('parent',last.settings.origin.slice(2)),
    save('roles',JSON.stringify(last.settings.roles)),...observer(seq[0]),...observer(last),card]);
  const outside=save('before',bytes(readFileSync(card)));
  const common=tag=>{
    const folder=dir('held'+tag);
    for(const [i,k] of names.entries())put(join(folder,k),last.held[i]);
    return [card,outside,folder,save('receipt'+tag,last.seal),save('prior'+tag,bytes(last.seal)),path('side'+tag)];
  };
  const a=common('A'),b=common('B'),work=path('cache');
  const failed=await service(points,12,port=>run(['start',...a,work,port],'',false));
  assert.ok(failed[0][0]===11&&failed.at(-1)[0]===12);
  assert.ok(!readdirSync(root).includes('sideA'));
  assert.ok(readdirSync(work).some(x=>x.startsWith('group-')));
  // A different loopback source must finish, even without the earlier
  // proofs. It never sees a name, round, archive receipt or witness digest.
  points.delete(tip(seq[0]));
  const resumed=await service(points,null,async port=>{
    const a1=await run(['resume',...a,work,port]);
    assert.ok(a1.reused>0&&a1.requests>0);
  });
  assert.ok(resumed.length&&resumed.every(q=>q[0]===12));
  assert.deepEqual(readdirSync(a[5]).sort(),stops.map(x=>kind(x.settings.end)));
  dir('sideB');
  for(const {held,settings} of stops)put(join(b[5],kind(settings.end)),
    Buffer.from(rows(held[4]).reverse().map(x=>JSON.stringify(x)).join('\n')+'\n'));
  async function hold(input,k){
    const receipt=path('inventory'+k);
    await run(['retain',...input,receipt]);
    return [...input,receipt,save('kept'+k,bytes(readFileSync(receipt)))];
  }
  const left=await hold(a,'A'),right=await hold(b,'B');
  assert.notDeepEqual(readFileSync(left[6]),readFileSync(right[6]));
  const checks=await run(['check',...left]);
  assert.deepEqual(checks.heights,[11,12,14]);
  const nonce=save('nonce','f'.repeat(64));
  for(const [side,k] of [[left,'A'],[right,'B']]){
    const row=await run(['answer',...side,nonce,path('reply'+k)]);
    assert.deepEqual(row,checks);
    await run(['page',...side,path('view'+k)],'mist\n');
  }
  for(const key of ['reply','view'])assert.deepEqual(readFileSync(path(key+'A')),readFileSync(path(key+'B')));
  assert.match(readFileSync(path('viewB'),'utf8'),/Content-Security-Policy/);
  await run(['page',...left,path('none')],'fern\n',false);
  await run(['check',...b,...left.slice(6)],'',false);
  await run(['start',...left],'',false);
  // The observer retains each opening before the restart. This local
  // practice has one kernel, so it must refuse an observed reboot claim.
  const exercise=save('exercise','6'.repeat(64)),rev='8'.repeat(40);
  const A=['practice',rev,'a',exercise,...left],B=['practice',rev,'b',exercise,...right];
  const visit=(args,ok=true)=>run(args,'',ok,'transfer-ceremony.mjs');
  const items=[];
  for(const role of [A,B]){
    const key=role[2],pre=path('before-'+key),arr=path('arrival-'+key);
    await visit(['before',...role,pre]);
    const keep=save('pre-'+key,bytes(readFileSync(pre)));
    items.push([pre,keep,arr]);
    await visit(['arrive',...role,pre,keep,arr]);
  }
  const [[pa,ka,ar],[pb,kb,br]]=items;
  await visit(['arrive',...A,pa,kb,path('none')],false);
  const observed=[...A];observed[0]='observed';
  const once=path('real-before');
  // A temporary store must not be eligible for observed use.
  if(root.startsWith('/tmp/'))await visit(['before',...observed,once],false);
  const log=dir('timeline');
  const lock=['lock',log,'-','1','practice',rev,exercise,outside,ka,kb,ar,br,path('lock')];
  await visit(lock.with(-4,ka),false);
  await visit(lock.with(-3,br).with(-2,ar),false);
  await visit(lock);
  await visit(['issue',log,path('lock'),'1',path('none')],false);
  await visit(['arm',log,path('lock'),'1','practice',path('arm')]);
  await visit(['stopped',log,path('arm'),'1','practice',path('stopped')]);
  await visit(['issue',log,path('stopped'),'1',path('issue')]);
  await visit(['answer',...A,pa,ka,log,path('stopped'),path('none')],false);
  const issue=path('issue'),ra=path('report-a'),rb=path('report-b');
  await visit(['answer',...A,pa,ka,log,issue,ra]);
  await visit(['answer',...B,pb,kb,log,issue,rb]);
  assert.notDeepEqual(readFileSync(ra),readFileSync(rb));
  for(const file of [pa,pb,ar,br,ra,rb])assert.doesNotMatch(readFileSync(file,'utf8'),
    /mist|fern|0x[0-9a-f]{40}|\/home\/|\/tmp\/|\bCredit\b/i);
  const review=['review',log,issue,'1',ra,rb,path('final')];
  await visit(review.with(5,ra),false);
  const comparison=await visit(review);
  assert.equal(comparison.practice,true);
  assert.equal(comparison.distinctBootMarks,1);
  assert.equal(comparison.matchingFileCommitments,false);
  assert.equal(comparison.postCutoffAnswersMatched,true);
  assert.deepEqual(comparison.heights,[11,12,14]);
  for(const f of ['independentCustody','restartProved','selectedNameRequested','builderAbsenceProved','release'])
    assert.equal(comparison[f],false);
  assert.deepEqual(await visit(['audit',log,path('final')]),comparison);
  await visit(['audit',log,issue],false);
  const witnessed=['page',...A,pa,ka,log,issue,path('final')];
  await visit(['page',...A,pa,ka,log,issue,issue,path('none')],false);
  // No page is produced until the complete log, challenge and own
  // response have all been re-opened with separately held anchors.
  await run([...witnessed,path('after-review')],'mist\n',true,'transfer-ceremony.mjs');
  assert.deepEqual(readFileSync(path('after-review')),readFileSync(path('viewA')));
  await run([...witnessed,path('none')],'fern\n',false,'transfer-ceremony.mjs');
  const previousReport=readFileSync(join(log,'review.json'));
  writeFileSync(join(log,'review.json'),previousReport.subarray(0,-10));
  await visit([...witnessed,path('none')],false);
  writeFileSync(join(log,'review.json'),previousReport);

  const proof=join(a[5],kind(11));
  writeFileSync(proof,readFileSync(proof).subarray(0,100));
  await run(['page',...left,path('none')],'mist\n',false);
  await visit(['answer',...A,pa,ka,log,issue,path('none')],false);
  assert.ok(!readdirSync(root).includes('none'));
  assert.deepEqual(await run(['check',...right]),checks);
}

test('interrupt local acquisition, replace the source, stop it, then reopen and compare two encodings',async()=>{
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolate network first');
  const staging=mkdtempDisposableSync(join(tmpdir(),'holder-station-'));
  try{await drill(staging.path)}finally{staging.remove()}
});
