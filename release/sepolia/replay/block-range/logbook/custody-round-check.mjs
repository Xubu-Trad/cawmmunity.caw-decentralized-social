// Local fault test only. Use separate existing input stores, with no cross-
// directory access between the two receiving processes. Same operator.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,join,sep} from 'node:path';
import {randomBytes} from 'node:crypto';
import {realpathSync,mkdirSync,mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {bindingOf} from './recover.mjs';
import {input} from '../state/state.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';

const path=f=>fileURLToPath(new URL(f,import.meta.url));
const root=realpathSync(path('../../../../../'));
const cli=path('custody-round.mjs');
const load=p=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(p)));
const nonce=()=>randomBytes(32).toString('hex'); // public exercise identifier only
const disjoint=(a,b)=>a!==b&&!a.startsWith(b+sep)&&!b.startsWith(a+sep);

function trial(which,lhs,rhs,copies){
  assert(['first','second'].includes(which));
  const a=realpathSync(lhs),b=realpathSync(rhs);
  assert(disjoint(a,b)&&disjoint(a,root)&&disjoint(b,root));
  const tip=load(path('../eels/results/'+which+'.json')).terminalHash;
  const comparison=copies?null:load(path('results/stop-'+which+'.json')).completeViewsSHA256;
  const binding=bindingOf(load(join(a,'roles')));
  const id=nonce(),common=['trial',tip,binding,comparison];
  const guard="const p=process.permission;if(!p||p.has('fs.read',process.env.OTHER)||p.has('child')||p.has('fs.write'))process.exit(81);";
  let processes=0;
  function invoke(side,op,fields=[],code=0,round=id,caseName='normal'){
    processes++;
    const [own,other,end]=side==='a'?[a,b,['records',...['blocks','receipts','proofs'].map(x=>join(a,x+'.ndjson'))]]:
      [b,a,['held',join(b,'roles'),join(b,'partial')]];
    const allow=[],options=copies?['trial-state',tip,binding]:common;
    if(copies){
      const dir=join(copies,side);
      allow.push('--allow-fs-read='+dir);
      const seen=caseName==='reverse'?['170','97']:['97',caseName==='normal'?'170':caseName];
      options.push(...seen.map(n=>join(dir,n)));
    }
    const cmd=[process.execPath,'--permission','--allow-fs-read='+root,'--allow-fs-read='+own,...allow,
      '--import','data:text/javascript,'+encodeURIComponent(guard),
      cli,op,side,round,...options,...fields,'--',...end];
    const res=spawnSync('unshare',['--user','--map-current-user','--net','--',...cmd],
      {cwd:own,timeout:90000,maxBuffer:512*1024,env:{OTHER:other,PATH:process.env.PATH},
        encoding:'utf8',input:''});
    if(res.status!==code)throw Error('unexpected '+side+' '+op+' exit '+res.status);
    if(code===2){assert.equal(res.stdout,'');assert.match(res.stderr,/^INCOMPLETE/);return}
    assert.equal(res.stderr,'');
    return JSON.parse(res.stdout);
  }
  // Seven new processes before the exercise cutoff. No endpoint or file
  // controlled by the other side is visible even during preparation.
  const offers=[invoke('a','offer').offer,invoke('b','offer').offer];
  assert.notEqual(offers[0],offers[1]);
  const locked=invoke('a','confirm',offers).seal;
  assert.equal(invoke('b','confirm',offers).seal,locked);
  for(const side of ['a','b']){
    const stage=invoke(side,'ready',[...offers,locked]);
    assert(stage.retainedSealMatches&&!stage.challengeIssued&&!stage.otherStorageChecked);
    assert(!stage.timeProved&&!stage.outageObserved&&!stage.independentCustody);
  }
  invoke('a','ready',[...offers,nonce()],2);
  const challenge=nonce();
  const request=[...offers,locked,challenge];
  const l=invoke('a','answer',request).response,r=invoke('b','answer',request).response;
  assert.notEqual(l,r);
  invoke('b','restore',[...request,r],2);
  invoke('b','restore',[...offers,locked,nonce(),l],2);
  invoke('b','answer',request,2,nonce());
  invoke('a','confirm',offers.slice().reverse(),2);
  if(copies){
    // A real matching response from the other side never supplies a missing proof.
    for(const scenario of ['missing','other','reverse'])
      invoke('b','restore',[...request,l],2,id,scenario);
  }
  const x=invoke('a','restore',[...request,r]);
  const y=invoke('b','restore',[...request,l]);
  assert.deepEqual(x.recovered,y.recovered);
  assert(x.otherResponseMatches&&y.otherResponseMatches&&x.recovered.privateOutput);
  if(copies){
    assert.deepEqual(x.checkedStorageHeights,[97,170]);
    assert.deepEqual(y.recovered.checkedStorageHeights,[97,170]);
    assert.equal(x.scope,'LOCAL_PROSPECTIVE_STORAGE');
    assert.equal(x.priorViewsCompared,0);
    assert.equal(y.recovered.accountStorageCompared,true);
    assert.equal(x.allHeightsStorageChecked,false);
    assert.equal(processes,18);
  }else assert.equal(processes,15);
  const {changes,history}=y.recovered;
  const ix=changes.findIndex(row=>row.height===20);
  assert(ix>0);
  const before=changes[ix-1],after=changes[ix];
  assert(before.owner!==after.owner&&+before.Epoch+1===+after.Epoch);
  for(const k of ['Credit','Stake','Direct','Rewards','Pending']){
    assert.equal(before[k],after[k]);assert(BigInt(after[k])>0n);
  }
  assert(history.posts.some(p=>p.Writer===before.owner&&p.Epoch===before.Epoch&&p.Block<20&&after.postIds.includes(p.ID)));
  return {which,scope:copies?'LOCAL_STORAGE_REHEARSAL':'LOCAL_PROSPECTIVE_FAULT_TEST',operators:1,processes,
    localPreCutoffChecks:2,wrongSavedSealRefused:true,
    ...(copies?{checkedStorageHeights:[97,170],priorViewSummaryUsed:false,
      missingStorageRefused:true,wrongTrialProofRefused:true,reversedHeightsRefused:true,
      sharedLocalProofSource:true,allHeightsStorageChecked:false}:{}),
    firstSource:'NDJSON',secondSource:'RETAINED_DIRECTORY',bothNetworkIsolated:true,
    peerDirectoriesDenied:true,bothOffersAgreed:true,bothRepliesVerified:true,
    reflectedReplyRefused:true,differentRoundRefused:true,rolesReversedRefused:true,
    reusedReplyRefused:true,privateResultsIdentical:true,views:y.views,receipts:y.receipts,
    failed:y.failed,names:y.names,posts:y.posts,privateChanges:changes.length,
    earlierWriterPreserved:true,positiveAmountsPreserved:true,originalOutageReproduced:false,
    timeProved:false,independentCustody:false,publicFinality:false,signingAuthorityRecovered:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    assert(process.argv.length===4||process.argv.length===5);
    const [left,right,source]=process.argv.slice(2);
    const result=['first','second'].map(x=>{
      const a=join(left,x),b=join(right,x);
      if(!source)return trial(x,a,b);
      const work=mkdtempDisposableSync(join(tmpdir(),'recovery-check-'));
      try{
        const frame=(which,height)=>input(join(source,which+'-'+height+'.json'));
        for(const side of ['a','b']){
          const dir=join(work.path,side);
          mkdirSync(dir,{mode:0o700});
          const copy=(name,buf)=>writeFileSync(join(dir,name),buf,{flag:'wx',mode:0o600});
          for(const height of ['97','170'])copy(height,frame(x,height));
          if(side==='b')copy('other',frame(x==='first'?'second':'first','170'));
        }
        return trial(x,a,b,work.path);
      }finally{work.remove()}
    });
    console.log(JSON.stringify(result,null,2));
  }catch(e){
    console.error('INCOMPLETE. '+(/^unexpected [ab] [a-z]+ exit [0-9]+$/.test(e.message)?
      e.message:'Check isolated readers and both stores.'));
    process.exitCode=2;
  }
}
