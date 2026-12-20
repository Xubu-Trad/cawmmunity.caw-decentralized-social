// Stop only the disposable collector created here. The two receipt sources
// and the two storage responders in this fixture share one operator.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {readFileSync,readdirSync,writeFileSync,mkdtempDisposableSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {read} from '../../../observer/transport.mjs';
import {example,serve} from './rehearsal.mjs';
import {collect,Missing} from './acquire.mjs';
import {unpack,recover,selected,flags} from './recover.mjs';
import {install} from './private-files.mjs';
import {retain} from './retain.mjs';
import {split} from '../state/pieces.mjs';
import {fromTables} from '../state/account.mjs';

const receiver=fileURLToPath(new URL('./gather.mjs',import.meta.url));
const binary=resolve(process.argv[2]);
const extended=process.argv.length===5&&process.argv[3]==='--extended';
assert(process.argv.length===3||extended);
const sample=name=>readFileSync(join(resolve(process.argv[4]),name));
function continuation(){
  const {tip,binding,end,scope}=JSON.parse(sample('pins.json'));
  // Independent reference for the invented generator only.
  assert.equal(scope,'INVENTED_RECEIPT_EXAMPLE');
  assert.equal(end,14);
  assert.equal(tip,'0xb8fca15de7f593ab8a5fc4df28121f90184770409202e62939544541583ab79b');
  assert.equal(binding,'c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee');
  const roles=JSON.parse(sample('before.json'))[3].map(r=>r.slice(0,2));
  return [['blocks','receipts','proofs'].map(k=>sample(k+'.ndjson')),
    {end,tip,binding,roles,points:[11,12,13,14]}];
}
const [files,pins]=extended?continuation():example();
const {end,tip,roles,binding}=pins;
const {blocks,batches,proofs}=unpack(files,end);
const encode=data=>Buffer.from(JSON.stringify(data)+'\n');
const offline=mkdtempDisposableSync(join(tmpdir(),'caw-disconnected-'));
const cwd=offline.path,place=n=>join(cwd,n),roleFile=place('roles');
const logs=[place('odd'),place('even')];
const keep=(path,v)=>writeFileSync(path,encode(v),{mode:0o600,flag:'wx'});
const start=(bin,args,body)=>{
  const child=spawn(bin,args,{cwd,env:{},stdio:['pipe','pipe','pipe'],windowsHide:true,timeout:120000});
  const out=[],err=[];
  child.stderr.on('data',b=>err.push(b));
  child.stdout.on('data',b=>out.push(b));
  child.stdin.on('error',()=>{});
  const done=once(child,'close').then(([code,signal])=>({code,signal,out:Buffer.concat(out),err:Buffer.concat(err)}));
  child.stdin.end(body);
  return {child,done};
};
async function history(){
  const choose=(rows,i)=>new Map([...rows].filter(([n])=>n%2===i));
  const sources=[];
  const counts=[0,0];
  try{
    for(const i of [0,1]){
      const s=await serve({blocks:choose(blocks,i),batches:choose(batches,1-i),
        proofs:proofs.filter(v=>roles.findIndex(r=>r[0]===v.address)%2===i)},i);
      sources.push(s);
      // Let the existing local collector establish each scope. Neither
      // source has enough information to return a full inventory.
      await assert.rejects(retain(logs[i],pins,[s.rpc]),Missing);
    }
    const {report}=await collect(sources.map(s=>s.rpc),pins,(kind,n,value)=>{
      // Retain each validated reply only on the side that supplied it.
      const side=kind==='receipts'?1-n%2:n%2;
      install(logs[side],kind+'-'+n+'.json',encode(value));
      counts[side]++;
    });
    for(const i of [0,1]){
      const {header,receipts,account}=report.metrics[i];
      assert.equal(header.used+receipts.used+account.used,counts[i]);
    }
    return {receipts:report.receipts,shards:counts};
  }finally{for(const s of sources)await s.stop()}
}
function reader(point,mode,dirs,extra=[],name='',archives=logs){
  const args=[mode,String(point),String(end),tip,binding,roleFile,...archives,'--',...dirs];
  if(extra.length)args.push('--',...extra);
  return start(process.execPath,[receiver,...args],name?name+'\n':'');
}
async function result(proc){
  const v=await proc.done;
  assert.equal(v.signal,null);
  assert.equal(v.code,0,v.err.toString());
  assert.equal(v.err.length,0);
  return JSON.parse(v.out);
}
async function refuse(proc){
  const v=await proc.done;
  assert.equal(v.signal,null);assert.equal(v.code,2);
  assert.equal(v.out.length,0);assert.match(v.err.toString(),/^INCOMPLETE\b/);
}
async function server(input,run){
  const worker=start(binary,[],encode(input));
  try{
    const endpoint=await Promise.race([once(worker.child.stdout,'data').then(([b])=>b.toString().trim()),
      worker.done.then(()=>{throw Error('fixture exited')})]);
    assert(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(endpoint));
    return await run(endpoint);
  }finally{
    if(worker.child.exitCode===null)worker.child.kill();
    await worker.done;
  }
}
function capture(frame,point,side){
  const [,headers,nodes,items]=JSON.parse(frame),header=blocks.get(point)[0];
  assert.equal(headers[0][3],header.stateRoot);
  assert.deepEqual(items.map(item=>item.slice(0,2)),roles);
  return {header,nodes,tables:side.map(i=>items[i][2])};
}
async function interrupt(point,folder,endpoint){
  // The test relay can only forward to this process's loopback fixture.
  // It stops the collector on the third proof request. The first two must
  // already be durable, even though a completion report never existed.
  let first,cut=false,seen=0;
  const gate=createServer(async(req,res)=>{
    try{
      assert.equal(req.url,'/');assert.equal(req.method,'POST');
      let text='';
      for await(const b of req){text+=b;assert(text.length<4096)}
      const q=JSON.parse(text);
      if(q.method==='eth_getProof'){
        assert.equal(q.params[0],roles[seen][0]);
        assert.deepEqual(q.params[2],{blockHash:blocks.get(point)[0].hash,requireCanonical:true});
        seen++;
        if(seen===3){
          cut=first.child.kill('SIGKILL');
          res.destroy();
          return;
        }
      }else assert.equal(q.method,'eth_chainId');
      const response=await read(endpoint,q);
      res.writeHead(200,{'Content-Type':'application/json'});res.end(encode(response));
    }catch{res.writeHead(400);res.end()}
  });
  gate.listen(0,'127.0.0.1');await once(gate,'listening');
  try{
    first=reader(point,'--fill',[folder],['http://127.0.0.1:'+gate.address().port]);
    const stopped=await first.done;
    assert(cut&&stopped.signal==='SIGKILL'&&stopped.code===null);
    assert.equal(stopped.out.length,0);
    assert.equal(readdirSync(folder).filter(f=>f.startsWith('storage-')).length,2);
  }finally{
    const closed=once(gate,'close');gate.close();gate.closeAllConnections();await closed;
  }
}

async function exercise(point,control,previous){
  const file=['before','after','published','withdrawn'][point-11]+'.json';
  const frame=extended?sample(file):readFileSync(new URL('./example/'+file,import.meta.url));
  const left=place('left-'+point),right=place('right-'+point);
  const seed=[left],copies=[right,left];
  await server(capture(frame,point,[0,1]),endpoint=>interrupt(point,left,endpoint));
  const partial=await reader(point,'--plan',seed).done;
  assert.equal(partial.code,0);
  const planned=partial.out.toString().trim().split('\n').map(s=>JSON.parse(s));
  assert.deepEqual(planned.map(q=>q.params[0]),roles.slice(2).map(r=>r[0]));
  const original=readdirSync(left).sort().map(f=>readFileSync(join(left,f)));
  const resumed=await server(capture(frame,point,[2,3]),
    url=>result(reader(point,'--fill',copies,[url])));
  assert.equal(resumed.verifiedFromDisk,true);
  assert.equal(resumed.stats.disk,2);
  assert.equal(resumed.stats.proofSources[0].unavailable,0);
  assert.equal(resumed.stats.proofSources[0].invalid,0);
  assert.equal(resumed.stats.proofSources[0].accepted,resumed.stats.fetched);
  assert.deepEqual(readdirSync(left).sort().map(f=>readFileSync(join(left,f))),original);
  // No listeners exist during any selection, read or negative check.
  for(const dir of copies)await refuse(reader(point,'--check',[dir]));
  for(const log of logs)await refuse(reader(point,'--check',copies,[],'',[log]));
  const offlineReport=await result(reader(point,'--check',copies.toReversed()));
  assert.equal(offlineReport.stats.fetched,0);
  assert.deepEqual(offlineReport.audit,resumed.audit);
  let failedReads=0;
  if(extended){
    for(const name of ['mist','fern']){
      for(const dir of copies){
        await refuse(reader(point,'--read',[dir],[],name));
        failedReads++;
      }
      for(const log of logs){
        await refuse(reader(point,'--read',copies,[],name,[log]));
        failedReads++;
      }
      await refuse(reader(point,'--read',[right],[],name,[logs[0]]));
      failedReads++;
    }
    await refuse(reader(point,'--read',copies,[],'unregistered'));
    failedReads++;
    assert.equal(failedReads,11);
  }
  const next=[];
  const {headers,state}=split(frame);
  for(const [i,name] of ['mist','fern'].entries()){
    const prior=previous.length?[place('position-'+(point-1)+'-'+i)]:[];
    const result1=await result(reader(point,'--read',copies,prior,name));
    const inverse=await result(reader(point,'--read',copies.toReversed(),prior,name,logs.toReversed()));
    assert.deepEqual(result1,inverse);
    if(extended){
      assert.deepEqual(result1,await result(reader(point,'--read',copies,prior,name,logs.toReversed())));
      assert.deepEqual(result1,await result(reader(point,'--read',copies.toReversed(),prior,name)));
    }
    const {account,person,audit,choiceSent}=result1;
    assert.equal(choiceSent,false);
    assert.equal(account.position.state,previous.length?'ADVANCED':'FIRST_VIEW');
    const view=selected(control,point,name);
    assert.deepEqual(account.account,view.account);
    assert.deepEqual(account.pool,view.pool);
    assert.equal(account.block,view.head);
    const full=fromTables([headers,state],{end,point,tip,binding,name});
    for(const k of ['tokenId','owner','Epoch','Credit','Stake','Pending','Rewards','Direct'])
      assert.equal(account.account[k],full.account[k]);
    assert.equal(account.proof.walletNonceFromStorage,full.walletNonce);
    assert.equal(account.walletTokens,full.walletTokens);
    assert.equal(person.holderAtView,view.account.owner);
    assert.equal(audit.retainedZeroRecords,0);
    assert.equal(audit.registeredAtPoint,2);
    keep(place('position-'+point+'-'+i),account.position.cursor);
    next.push(result1);
  }
  if(point===12){
    const [then]=previous,[now]=next;
    assert.notEqual(now.person.holderAtView,then.person.holderAtView);
    for(const k of ['credit','stake','pending','rewards','earnedDirect'])
      assert.equal(now.person[k],then.person[k]);
    const post=now.person.posts.find(p=>p.token===now.person.token);
    assert.equal(post.Writer,then.person.holderAtView);
    assert.equal(post.holderAtView,now.person.holderAtView);
    assert.equal(now.account.ownership.at(-1).kind,'handoff');
  }
  if(extended)compare(point,next,previous);
  const {audit,stats}=resumed;
  return {next,report:{point,registered:audit.registeredAtPoint,slots:audit.checkedSlots,
    receiptsChecked:audit.receiptsThroughPoint,posts:audit.postsThroughPoint,firstProcessInterrupted:true,
    savedBeforeStop:stats.disk,requestedOnRestart:stats.fetched,rounds:stats.rounds,
    refusedAlone:4,namesReadAfterAllStops:next.length,matchedBothOrders:true,
    ...(extended?{failedPrivateSelections:failedReads,orderPairsPerName:4,matchedHandCalculated:true}:{}),
    accountAndHistoryMatched:true,untouchedFirstCopy:true}};
}
// Amounts in whole trial units. These expectations never read the table
// or the history under test. Credit already includes outstanding rewards.
function compare(point,next,previous){
  const at=point-11;
  const units=n=>String(BigInt(n)*10n**18n);
  const [a,b]=next.map(r=>r.person);
  for(const {account} of next){
    assert.equal(account.walletTokens,units([12000,12000,9500,17000][at]));
    assert.equal(account.proof.walletNonceFromStorage,['1','1','3','4'][at]);
    assert.equal(account.proof.walletNonceCompared,false);
    assert.equal(account.pool.escrow,units([100000,100000,102500,95000][at]));
  }
  assert.equal(a.credit,units([51900,51900,49400,41900][at]));
  assert.equal(a.pending,units(at<2?5400:0));
  assert.equal(a.rewards,units(5400));assert.equal(a.stake,units(100));
  assert.equal(a.earnedDirect,units(1600));
  assert.equal(b.credit,units(at<2?47800:52800));
  assert.equal(b.pending,units(at<2?0:5000));
  assert.equal(b.rewards,units(at<2?5000:10000));assert.equal(b.stake,units(200));
  const mine=a.posts.filter(p=>p.token===a.token);
  assert.equal(mine.length,at<2?1:2);
  const first=mine.at(-1);
  assert.equal(first.Body,'A light in the valley. 灯');
  assert.equal(first.Epoch,'1');assert.equal(first.Block,8);
  assert.equal(first.holderAtView,a.holderAtView);
  if(at===0)assert.equal(first.Writer,a.holderAtView);
  else{
    assert.equal(a.holderAtView,roles[3][0]);assert.equal(a.epochAtView,'2');
    assert.notEqual(first.Writer,a.holderAtView);
    const old=previous[0].person.posts.find(p=>p.ID===first.ID);
    for(const key of ['Block','Writer','Epoch','Body','Sequence','blockHash'])assert.equal(first[key],old[key]);
    assert.equal(b.holderAtView,previous[1].person.holderAtView);
  }
  if(at>=2){
    assert.equal(mine[0].Writer,a.holderAtView);assert.equal(mine[0].Epoch,'2');
    assert.equal(mine[0].Block,13);assert.equal(mine[0].Body,'The lantern has changed hands. 引き継ぐ灯');
    assert.notEqual(mine[0].ID,first.ID);
  }
}
try{
  keep(roleFile,roles);
  const original=await history();
  const control=recover(files,pins);
  const a=await exercise(11,control,[]);
  const b=await exercise(12,control,a.next);
  const observations=[a.report,b.report];
  if(extended){
    const c=await exercise(13,control,b.next);
    const d=await exercise(14,control,c.next);
    observations.push(c.report,d.report);
  }
  console.log(JSON.stringify({scope:extended?'INVENTED_LOCAL_FOUR_HEIGHT_RESTART':'INVENTED_LOCAL_TWO_HEIGHT_RESTART',
    ...(extended?{nonzeroWalletTransition:true,postAfterHandoff:true,storageCounterOnly:true,
      walletCounterMatchedToTransactions:false,withdrawalAfterPost:true}:{}),
    oneOperator:true,checkpointAuthenticatedIndependently:false,liveAccountUsed:false,
    handoffPreserved:true,originalWriterPreserved:true,selectionAfterDisconnect:true,
    completePublicHistory:false,publicReleaseReady:false,original,observations,...flags},null,2));
}finally{offline.remove()}
