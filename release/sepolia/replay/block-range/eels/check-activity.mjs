// Cross-implementation comparison. All detail travels over local pipes.
// The Python child sees the incomplete sources, never the JavaScript
// answers, control statements, names, selected posts or expected rewards.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempDisposableSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {sample,put,encode} from '../logbook/adopt-fixture.mjs';
import {fragments} from '../logbook/fragment-fixture.mjs';
import {timeline} from '../logbook/activity.mjs';
import {bindingOf,flags} from '../logbook/recover.mjs';
import {file} from '../logbook/private-files.mjs';
import {worker} from './isolated-read.mjs';
import {weights} from './weight-trial.mjs';

const local=()=>mkdtempDisposableSync(join(tmpdir(),'caw-activity-'));
const json=path=>JSON.parse(readFileSync(fileURLToPath(new URL(path,import.meta.url))));
const digest=v=>createHash('sha256').update(JSON.stringify(v).replace(
  /[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex');
const options=process.argv.slice(2);
const isolated=options[0]==='--isolated';
if(isolated)options.shift();

function test(folder,script='activity_probe.py'){
  const [bin,args]=worker(folder,isolated,script);
  return (params,input='',status=0)=>{
    const r=spawnSync(bin,[...args,...params],{input,env:{},cwd:folder,timeout:120000,maxBuffer:16*1024*1024});
    assert(!r.signal&&!r.error&&r.status===status);
    if(status){
      assert.equal(r.stdout.length,0);
      assert(/^INCOMPLETE/.test(r.stderr)&&!/Traceback|0x|mist|fern|badquery|ndjson/.test(r.stderr));
      return;
    }
    assert(!r.stderr.length);
    return JSON.parse(r.stdout);
  };
}

function arithmetic(){
  const scratch=local();
  try{
    const {events,vector,highest,moves,spends,sameOwner}=weights();
    const value=test(scratch.path)(['--weights'],JSON.stringify(events));
    assert.deepEqual(value,vector);
    return {maxActive:highest,leafSwaps:moves,rewardSpends:spends,feesExcludingMultipleNames:sameOwner,...value};
  }finally{scratch.remove()}
}

function held(name,original,controls){
  assert(['first','second'].includes(name));
  const roles=JSON.parse(file(join(original,name,'roles')));
  const files=['blocks','receipts','proofs'].map(k=>file(join(original,name,k+'.ndjson')));
  const control=json('./results/'+name+'.json');
  const points=[7,13,17,19,20,25,97,98,99,169,170];
  const ref=JSON.parse(file(join(controls,'reference-'+name+'.json')));
  assert.equal(ref.scope,'LOCAL_EELS_CANCUN_REPLAY');
  assert.equal(control.scope,'LOCAL_TWO_EXECUTION_READERS');
  assert.equal(ref.blocksSha256,control.blocksSha256);
  assert.equal(ref.nodesSha256,control.nodesSha256);
  assert.deepEqual(ref.views.map(v=>({height:v.height,sha256:digest(v)})),control.accountViews);
  assert.deepEqual(ref.views.map(v=>v.height),points);
  return {files,options:{tip:control.terminalHash,end:170,binding:bindingOf(roles),points},views:ref.views};
}

function compareControl(a,c){
  assert.deepEqual([a.token,a.holderAtView,a.epochAtView,a.credit,a.stake,a.earnedDirect,a.rewards,a.pending],
    [c.tokenId,c.owner,c.Epoch,c.Credit,c.Stake,c.Direct,c.Rewards,c.Pending]);
  assert.equal(a.posts.filter(p=>p.token===a.token).length,(c.posts??[]).length);
  for(const p of c.posts??[]){
    const actual=a.posts.find(v=>v.ID===p.ID);
    for(const field of ['Block','Sequence','Body','Epoch','Writer'])assert.equal(actual[field],p[field]);
  }
  return (c.posts??[]).length;
}

function check(label,fixture){
  const {files,options:pins,views}=fixture;
  const {end,tip,binding,points}=pins;
  const {sets,deliveries,receipts}=fragments(fixture);
  const dir=local(),head=[String(end),tip,binding,points.join(',')];
  const receipt=receipts.find(r=>Number(r.blockNumber)===(end===170?20:12));
  assert(receipt);
  let answers,cli=0;
  try{
    const first=join(dir.path,'a'),second=join(dir.path,'b');
    const give=(name,part)=>{const path=join(dir.path,name);put(path,part);return path};
    const read=test(dir.path);
    const incomplete=sets.map((group,i)=>give('gap'+i,encode(group.filter(r=>r!==receipt))));
    read([...head,...incomplete],'',2);
    const supply=give('recovered',encode([receipt]));
    answers=read([...head,...incomplete,supply]);
    put(first,deliveries[0]);put(second,deliveries[1]);
    assert.deepEqual(read([...head,second,first]),answers);
    const bad=give('disagree',encode([{...receipt,status:receipt.status==='0x0'?'0x1':'0x0'}]));
    read([...head,second,first,bad],'',2);
    if(!views&&end===12){
      const interactive=test(dir.path,'activity_reader.py');
      const choice=(op,query='',code=0)=>interactive([op,'12','12',tip,binding,second,first],query,code);
      assert.deepEqual(choice('summary'),answers[12].summary);
      const a=choice('activity','mist').localResult;
      assert.deepEqual(a,answers[12].records[a.token][0]);
      const p=choice('find','灯').localResult[0];
      assert.equal(a.posts[0].ID,p.ID);
      const bookmark=choice('save',p.ID).localResult;
      assert.deepEqual(choice('open',bookmark).localResult,{available:true,post:p});
      const cursor=choice('inbox','mist').localResult;
      assert.deepEqual(cursor.incoming,[]);
      assert.deepEqual(choice('inbox','mist '+cursor.cursor).localResult.incoming,[]);
      choice('activity','badquery',2);
      choice('find','mist\nfern',2);
      choice('open',bookmark+'/other',2);
      cli=10;
    }
  }finally{dir.remove()}
  // All private source and child output files are now gone. The local
  // comparator still owns the originals and prior execution reports.
  let accounts=0,postControls=0,links=0,resets=0,updates=0;
  const previous=new Map();
  for(const [i,n] of points.entries()){
    const js=timeline(files,pins,n);
    const py=answers[n];
    assert.deepEqual(py.summary,js.summary);
    const names=views?Object.keys(views[i].names):['mist','fern'];
    assert.equal(names.length,Object.keys(py.records).length);
    assert.equal(py.links.length,js.summary.counts.publish);
    for(const name of names){
      const a=js.byName(name);
      const [b,inbox]=py.records[a.token];
      assert.deepEqual(b,a);
      assert.equal(inbox.resetRequired,previous.has(name)&&previous.get(name).epoch!==a.epochAtView);
      if(inbox.resetRequired){
        assert.deepEqual(Object.keys(inbox),['resetRequired']);
        resets++;
      }else{
        const earlier=previous.get(name)?.n??0;
        const wanted=a.incoming.filter(e=>e.recipientEpoch===a.epochAtView&&e.height>earlier);
        assert.deepEqual(inbox.incoming,wanted);
        updates+=wanted.length;
      }
      previous.set(name,{epoch:a.epochAtView,n});
      if(views)postControls+=compareControl(b,views[i].names[name]);
      accounts++;
      for(const p of a.posts.filter(p=>p.token===a.token)){
        const ref=js.bookmark(p.ID);
        const found=py.links.find(([v])=>v===ref);
        assert(found);
        assert.deepEqual(found[1],js.resolveBookmark(ref));
        links++;
      }
    }
  }
  assert(resets>0);
  const final=answers[end].summary;
  if(views){
    assert.equal(postControls,23);
    assert.equal(final.actionsCreditingDifferentHolderThanWriter,2);
  }
  return {label,points,matchedAccounts:accounts,publicationChecks:links,executionPostChecks:postControls,
    cursorResets:resets,freshIncoming:updates,missingAndContradictoryRefused:2,reverseMixedInputMatched:true,
    cliChecks:cli,counts:final.counts,reverted:final.failedThroughPoint,
    differentHolderThanWriter:final.actionsCreditingDifferentHolderThanWriter};
}

function main(){
  if(options.length===1&&options[0]==='--weights')
    return {scope:'SYNTHETIC_REWARD_ARITHMETIC',isolated,comparison:arithmetic()};
  let comparisons;
  if(options[0]==='--held'&&options.length===3){
    const sources=options.slice(1).map(p=>resolve(p));
    const first=held('first',...sources),second=held('second',...sources);
    assert.notEqual(first.options.tip,second.options.tip);
    comparisons=[check('first',first),check('second',second)];
  }else{
    assert(!options.length||(options.length===2&&options[0]==='--extended'));
    const fixture=sample(options.length?resolve(options[1]):null);
    if(!options.length)fixture.options.points=[8,9,11,12];
    comparisons=[check(options.length?'published and withdrawn':'transfer',fixture)];
  }
  return {scope:'LOCAL_RECEIPT_ACTIVITY_PARITY',isolated,implementations:['JavaScript','Python'],
    oneOperator:true,accountSelectionSentToArchive:false,externalNetworkRequired:false,
    feeScheduleAccepted:false,writeEnabled:false,publicReleaseReady:false,...flags,comparisons};
}

try{console.log(JSON.stringify(main(),null,2))}
catch{
  console.error('INCOMPLETE. Check the offline comparison, receiver environment and retained local inputs.');
  process.exitCode=2;
}
