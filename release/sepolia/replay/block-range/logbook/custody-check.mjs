// Private rehearsal. Deliberately model loss, not an outside operator.
// Child readers have no network namespace peers and no read access to the original
// paths. Their aggregate output is compared to a prior two-reader commitment.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve,sep} from 'node:path';
import {mkdtempDisposableSync,writeFileSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {bindingOf} from './recover.mjs';
import {input} from '../state/state.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';

const here=path=>fileURLToPath(new URL(path,import.meta.url));
const root=realpathSync(here('../../../../../'));
const tool=here('custody.mjs');
const json=path=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(path)));
const put=(path,data)=>writeFileSync(path,data,{mode:0o600,flag:'wx',flush:true});
function original(id,folder){
  const source=realpathSync(folder);
  assert(!source.startsWith(root+sep)&&source!==root);
  const peers=json(here('../eels/results/'+id+'.json'));
  const baseline=json(here('results/stop-'+id+'.json'));
  assert.equal(peers.scope,'LOCAL_TWO_EXECUTION_READERS');
  assert.equal(baseline.scope,'LOCAL_ARCHIVE_INTERRUPTION');
  const args=['trial',peers.terminalHash,bindingOf(json(join(source,'roles'))),baseline.completeViewsSHA256];
  const files=['blocks','receipts','proofs'].map(x=>join(source,x+'.ndjson'));
  const lines=input(files[1]).toString('utf8').trim().split(/\r?\n/);
  const i=lines.findIndex(line=>parseBoundedJson(line)[0]?.blockNumber==='0x14');
  assert(i>=0);
  const [missing]=lines.splice(i,1);
  return {id,args,source,files,lines,missing};
}
function invoke(args,source,other,local,want=0){
  const guard="const p=process.permission;if(!p||p.has('fs.read',process.env.ORIGINAL)||p.has('fs.read',process.env.ALTERNATE)||p.has('child')||p.has('fs.write'))process.exit(81);";
  const command=[process.execPath,'--permission','--allow-fs-read='+root,'--allow-fs-read='+local,
    '--import','data:text/javascript,'+encodeURIComponent(guard),tool,...args];
  const result=spawnSync('unshare',['--user','--map-current-user','--net','--',...command],{
    cwd:local,env:{PATH:process.env.PATH,ORIGINAL:source,ALTERNATE:other},
    timeout:45000,maxBuffer:524288,encoding:'utf8',input:''});
  if(result.status!==want)throw Error('receiver exit '+result.status);
  if(want===2){
    assert.equal(result.stdout,'');assert.match(result.stderr,/^INCOMPLETE/);return;
  }
  assert.equal(result.stderr,'');
  return JSON.parse(result.stdout);
}
function testTrial(trial,other,challenge){
  const {source,files,lines,missing,id,args}=trial;
  const work=mkdtempDisposableSync(join(tmpdir(),'held-restore-'));
  try{
    const dir=realpathSync(work.path);
    // Use the normal command to commit before withholding the originals.
    const prior=spawnSync(process.execPath,[tool,'commit',...args,...files],
      {encoding:'utf8',timeout:45000,maxBuffer:8192});
    assert.equal(prior.status,0);
    const {commitment}=JSON.parse(prior.stdout);
    const a=join(dir,'a'),b=join(dir,'b'),c=join(dir,'c'),d=join(dir,'d');
    const block=input(files[0]).toString('utf8').trim().split(/\r?\n/);
    put(a,block.filter((_,i)=>i%2).reverse().concat(lines).join('\n')+'\n');
    put(b,block.filter((_,i)=>i%2===0).reverse().join('\n')+'\n'+input(files[2]).toString('utf8'));
    const call=(op,fields,f,code)=>invoke([op,...args,...fields,...f],source,other.source,dir,code);
    const request=[commitment,challenge];
    call('answer',request,[b,a],2);
    put(c,other.missing+'\n');call('answer',request,[b,a,c],2);
    put(d,missing+'\n');
    const reply=call('answer',request,[b,d,a]);
    assert.equal(reply.views,166);assert.equal(reply.priorViewsCompared,11);
    const check=[...request,reply.response];
    call('verify',[commitment,'ae'.repeat(32),reply.response],[a,b,d],2);
    assert(call('verify',check,[a,b,d]).matched);
    const view=call('read-transfer',check,[d,a,b]);
    const after=view.changes.findIndex(x=>x.height===20);
    assert(after>0);
    const x=view.changes[after-1],y=view.changes[after],z=view.changes.at(-1);
    assert.notEqual(x.owner,y.owner);
    assert.equal(+x.Epoch+1,+y.Epoch);
    for(const k of ['Credit','Stake','Direct','Rewards','Pending']){
      assert.equal(x[k],y[k]);assert(BigInt(x[k])>0n);
    }
    assert.deepEqual(x.postIds,y.postIds);
    assert(view.history.posts.some(p=>p.Writer===x.owner&&p.Block<=19&&p.Epoch===x.Epoch&&y.postIds.includes(p.ID)));
    assert.equal(view.history.holderAtView,z.owner);
    assert.equal(view.history.credit,z.Credit);
    assert.equal(view.history.stake,z.Stake);
    assert.equal(view.history.earnedDirect,z.Direct);
    assert.equal(view.history.rewards,z.Rewards);
    return {id,...reply,matched:true,privateChanges:view.changes.length,priorWriterMatched:true,
      terminalAmountsMatched:true,missingTransferRefused:true,otherForkTransferRefused:true,
      restoredWithOneRecord:true,wrongChallengeRefused:true,receiverNetworkIsolated:true,
      receiverReadAccessToOriginals:false,operators:1};
  }finally{work.remove()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    assert.equal(process.argv.length,5);
    const [x,y,q]=process.argv.slice(2),a=original('first',x),b=original('second',y);
    assert(a.source!==b.source&&a.args[1]!==b.args[1]&&a.missing!==b.missing&&/^[0-9a-f]{64}$/.test(q));
    const results=[testTrial(a,b,q),testTrial(b,a,q)];
    assert.notEqual(results[0].response,results[1].response);
    console.log(JSON.stringify(results,null,2));
  }catch(e){
    console.error('INCOMPLETE. '+(/^receiver exit [0-9]+$/.test(e.message)?e.message:'Check local archive inputs, runtime and isolation.'));
    process.exitCode=2;
  }
}
