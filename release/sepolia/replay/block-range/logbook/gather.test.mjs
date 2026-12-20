// Invented twelve-block lineage. Only the mock sources see the input table.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,readFileSync,writeFileSync,readdirSync,chmodSync,
  symlinkSync,unlinkSync} from 'node:fs';
import {example} from './rehearsal.mjs';
import {retain} from './retain.mjs';
import {flags,unpack} from './recover.mjs';
import {hash,rlp,data} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {answer,project} from '../state/project.mjs';
import {proofName} from '../state/refill-scope.mjs';
import {gather,openName} from './gather.mjs';

const [files,options]=example();
const {points,...base}=options;
const program=fileURLToPath(new URL('./gather.mjs',import.meta.url));
const pinsAt=point=>({...base,point});
const f=point=>readFileSync(new URL('./example/'+(point===11?'before':'after')+'.json',import.meta.url));
const save=(path,v)=>writeFileSync(path,v,{mode:0o600});
const records=dir=>readdirSync(dir).sort().map(k=>[k,readFileSync(join(dir,k))]);
const disk=(name,fn)=>test(name,{skip:process.platform!=='linux'},async t=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'caw-offline-inventory-'));
  t.after(()=>tmp.remove());
  const dir=k=>join(tmp.path,k);
  function reader(input){
    const {blocks,batches,proofs}=unpack(input,base.end);
    return async (method,p)=>{
      if(method==='eth_chainId')return '0xaa36a7';
      if(method==='eth_getBlockByNumber')return blocks.get(Number(p[0]))?.[0];
      if(method==='eth_getBlockReceipts')return batches.get(Number(p[0]))?.[0];
      if(method==='eth_getProof'&&!p[1].length)return proofs.find(a=>a.address===p[0]);
      throw Error('method');
    };
  }
  const rpc=reader(files),log=dir('log');
  await retain(log,base,[rpc]);
  await fn(t,{dir,log,rpc,reader});
});
async function serve(t,point=12,edit=(req,result)=>result,frame=f(point),pins=pinsAt(point)){
  const calls=[];
  const server=createServer(async(req,res)=>{
    try{
      const body=[];
      for await(const b of req)body.push(b);
      const q=JSON.parse(Buffer.concat(body));
      calls.push(q);
      const result=q.method==='eth_chainId'?'0xaa36a7':
        edit(q,answer(frame,pins,[q]).responses[0]);
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({id:q.id,jsonrpc:'2.0',result}));
    }catch{res.writeHead(400);res.end()}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  async function close(){
    if(!server.listening)return;
    const closed=once(server,'close');
    server.close();server.closeAllConnections();await closed;
  }
  t.after(close);
  return {url:'http://127.0.0.1:'+server.address().port,calls,close};
}

disk('choose either name only after disconnect, then reconstruct the handoff without reassigning the post',async(t,{dir,log})=>{
  const rows=[];
  for(const point of points){
    const pins=pinsAt(point),d=dir(String(point)),source=await serve(t,point);
    const initial=await gather(pins,[log],[]);
    assert(!initial.complete&&initial.missing.length===4);
    const got=await gather(pins,[log],[d],{sources:[source.url],write:true});
    assert(got.complete&&got.audit.allReceiptNamesCompared&&got.audit.totalsMatch);
    assert.equal(got.audit.registeredAtPoint,2);
    assert.equal(got.stats.rounds,2);
    assert(source.calls.every(v=>v.method==='eth_chainId'||v.method==='eth_getProof'&&
      v.params[2].requireCanonical&&v.params[1].length<=16));
    assert(!/mist|fern/i.test(JSON.stringify(source.calls)));
    await source.close();
    const saved=records(d);
    const view=await openName(pins,[log],[d],'mist',rows[0]?.account.position.cursor);
    const other=await openName(pins,[log],[d],'fern');
    assert.notEqual(view.person.token,other.person.token);
    assert.deepEqual(saved,records(d));
    assert.equal(view.choiceSent,false);
    for(const [k,v] of Object.entries(flags))assert.equal(view.audit[k],v);
    assert.equal(view.account.proof.storageAlone,'INCOMPLETE_HISTORY');
    assert.equal(view.account.proof.walletNonceCompared,false);
    rows.push(view);
  }
  const [before,after]=rows;
  assert.notEqual(before.person.holderAtView,after.person.holderAtView);
  assert.equal(after.account.position.state,'ADVANCED');
  assert.equal(after.person.posts.find(p=>p.token===after.person.token).Writer,before.person.holderAtView);
  assert.deepEqual(after.account.ownership.map(r=>r.kind),['registration','handoff']);
  for(const key of ['credit','stake','earnedDirect','pending','rewards'])
    assert.equal(before.person[key],after.person[key]);
  const repeated=await openName(pinsAt(12),[log],[dir('12')],'mist',after.account.position.cursor);
  assert.equal(repeated.account.position.state,'UNCHANGED');
  assert.equal(repeated.account.position.newIncoming,0);
  const old=await openName(pinsAt(11),[log],[dir('11')],'mist',after.account.position.cursor);
  assert.equal(old.account.position.state,'REBUILD');
  assert.equal(old.account.position.clearPrevious,true);
});

disk('an interrupted round with one withheld role discloses no account and requests only the gap',async(t,{dir,log})=>{
  const pins=pinsAt(12),copies=[dir('parts')];
  const first=await serve(t,12,(req,result)=>req.params[0]===pins.roles[1][0]?undefined:result);
  const a=await gather(pins,[log],copies,{sources:[first.url],write:true});
  assert(!a.complete&&!a.files&&!a.proofs&&!a.audit);
  assert.equal(a.stats.fetched,3);
  await first.close();
  const left=await gather(pins,[log],copies);
  assert.equal(left.missing.length,1);
  assert.equal(left.missing[0].params[0],pins.roles[1][0]);
  await assert.rejects(openName(pins,[log],copies,'mist'),/incomplete coverage/);
  const second=await serve(t);
  const b=await gather(pins,[log],copies,{sources:[second.url],write:true});
  assert(b.complete&&b.stats.disk===3);
  assert.deepEqual(second.calls[1].params,left.missing[0].params);
  for(const q of second.calls.slice(1))assert([1,2].includes(pins.roles.findIndex(r=>r[0]===q.params[0])));
  const spare=await serve(t);
  const c=await gather(pins,[log],copies,{sources:[spare.url],write:true});
  assert(c.complete&&c.stats.fetched===0);
  assert.equal(spare.calls.length,0);
});

disk('unusable receipt coverage cannot select an account or send a storage query',async(t,{dir,log,rpc})=>{
  const pins=pinsAt(12);
  await retain(dir('spare'),base,[rpc]);
  const source=await serve(t);
  unlinkSync(join(log,'receipts-9.json'));
  await assert.rejects(gather(pins,[log],[dir('s')],{sources:[source.url],write:true}),/receipts/);
  assert.equal(source.calls.length,0);
  unlinkSync(join(dir('spare'),'header-10.json'));
  await assert.rejects(gather(pins,[dir('spare')],[]),/header/);
  const plan=await gather(pins,[log,dir('spare')],[]);
  assert(plan.missing.length>0&&!plan.complete);
  assert.equal(source.calls.length,0);
});

disk('a wrong role response fails over before retention and a damaged duplicate stops offline use',async(t,{dir,log})=>{
  const pins=pinsAt(11),a=dir('A'),b=dir('B');
  const wrong=await serve(t,11,(q,v)=>({...v,address:'0x'+'00'.repeat(20)}));
  const good=await serve(t,11);
  const run=await gather(pins,[log],[a],{write:true,sources:[wrong.url,good.url]});
  assert(run.complete&&run.stats.proofSources[0].invalid>0);
  assert((await gather(pins,[log],[b],{write:true,sources:[good.url]})).complete);
  const [q]=wrong.calls.slice(1),path=join(b,proofName(q));
  const all=records(a);
  save(path,'{}\n');
  await assert.rejects(gather(pins,[log],[a,b]));
  await assert.rejects(gather(pins,[log],[b,a]));
  unlinkSync(path);
  symlinkSync(join(a,proofName(q)),path);
  await assert.rejects(gather(pins,[log],[a,b]));
  assert.deepEqual(records(a),all);
});

disk('no implicit network, cross-height stores, supplied choice or unscoped outputs',async(t,{dir,log})=>{
  const pins=pinsAt(12),copies=[dir('cache')],source=await serve(t);
  await assert.rejects(gather({...pins,name:'fern'},[log],copies,{write:true,sources:[source.url]}),/point/);
  await assert.rejects(gather(pins,[log,log],copies),/directories/);
  await assert.rejects(gather(pins,[log],copies,{write:true,sources:['https://example.invalid']}),/local/);
  await assert.rejects(gather(pins,[log],copies,{sources:[source.url]}),/archives/);
  await assert.rejects(gather({...pins,binding:'0'.repeat(64)},[log],[]));
  await assert.rejects(gather({...pins,tip:'0x'+'00'.repeat(32)},[log],[]));
  assert.equal(source.calls.length,0);
  const result=await gather(pins,[log],copies,{write:true,sources:[source.url]});
  assert(result.complete);
  await source.close();
  await assert.rejects(gather(pinsAt(11),[log],copies),/different pins/);
  await assert.rejects(gather(pins,[log],[...copies,...copies]),/directories/);
  await assert.rejects(openName(pins,[log],copies,'missing'));
  await assert.rejects(openName(pins,[log],copies,'mist',['bad']));
  chmodSync(copies[0],0o755);
  await assert.rejects(gather(pins,[log],copies),/private/);
});

disk('CLI has no partial account or sensitive error text and revalidates the cursor',async(t,{dir,log})=>{
  const pins=pinsAt(12),source=await serve(t),d=dir('proofs'),roles=dir('roles');
  save(roles,JSON.stringify(pins.roles));
  const run=(mode,name='mist',...extra)=>spawnSync(process.execPath,[program,mode,'12','12',pins.tip,pins.binding,
    roles,log,'--',d,...extra],{encoding:'utf8',input:name+'\n',timeout:60000});
  assert((await gather(pins,[log],[d],{write:true,sources:[source.url]})).complete);
  await source.close();
  const plan=run('--plan');
  assert.equal(plan.status,0);assert.equal(plan.stdout,'');
  const first=run('--read');
  assert.equal(first.status,0);
  const view=JSON.parse(first.stdout);
  const prior=dir('private-position');
  save(prior,JSON.stringify(view.account.position.cursor));
  const second=run('--read','mist','--',prior);
  assert.equal(JSON.parse(second.stdout).account.position.state,'UNCHANGED');
  for(const resp of [run('--read','fern','--',prior),run('--read','no_such_name'),run('--check','mist','--',prior)]){
    assert.equal(resp.status,2);
    assert.equal(resp.stdout,'');
    assert(resp.stderr.includes('INCOMPLETE'));
    assert(!/mist|fern|no_such_name|private-position|0x/.test(resp.stderr));
  }
  const [k]=readdirSync(d).filter(key=>key.startsWith('storage-'));
  unlinkSync(join(d,k));
  const fail=run('--read');
  assert.equal(fail.status,2);
  assert.equal(fail.stdout,'');
  const gap=run('--plan');
  assert.equal(gap.status,0);
  assert.equal(JSON.parse(gap.stdout).method,'eth_getProof');
});

disk('a held-back transfer in storage cannot be accepted even if every individual path verifies',async(t,{dir,reader})=>{
  // This invented header commits to the old state and the new receipt set.
  // The two sources pass their own checks. The cross-check must still fail.
  const rows=b=>b.toString().trim().split('\n').map(line=>JSON.parse(line));
  const encode=xs=>Buffer.from(xs.map(x=>JSON.stringify(x)+'\n').join(''));
  const blocks=rows(files[0]),sets=rows(files[1]);
  const last=blocks.find(b=>Number(b.number)===12),h=ordinary(last);
  last.stateRoot=h[3]=blocks.find(b=>Number(b.number)===11).stateRoot;
  const tip=last.hash=hash(rlp(h.map(x=>data(x))));
  for(const item of sets.flat())if(Number(item.blockNumber)===12){
    item.blockHash=tip;
    for(const event of item.logs)if('blockHash' in event)event.blockHash=tip;
  }
  const early=project(f(11),pinsAt(11),['mist','fern']);
  const table=JSON.parse(f(11));table[1]=[h];
  const history=[encode(blocks),encode(sets),encode(early.responses.map(p=>({...p,storageProof:[]})))];
  const log=dir('stale-log'),copy=dir('stale-store'),pins={...pinsAt(12),tip};
  await retain(log,{...base,tip},[reader(history)]);
  const source=await serve(t,12,undefined,Buffer.from(JSON.stringify(table)),pins);
  await assert.rejects(gather(pins,[log],[copy],{write:true,sources:[source.url]}),/account discrepancy/);
  assert.equal(source.calls.filter(q=>q.method==='eth_getProof').length,5);
  await source.close();
  for(const name of ['fern','mist']){
    await assert.rejects(openName(pins,[log],[copy],name),/account discrepancy/);
  }
});
