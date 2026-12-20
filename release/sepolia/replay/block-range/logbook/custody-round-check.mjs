// Local fault test only. Use separate existing input stores, with no cross-
// directory access between the two receiving processes. Same operator.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,join,sep} from 'node:path';
import {randomBytes} from 'node:crypto';
import {realpathSync} from 'node:fs';
import {bindingOf} from './recover.mjs';
import {input} from '../state/state.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';

const path=f=>fileURLToPath(new URL(f,import.meta.url));
const root=realpathSync(path('../../../../../'));
const cli=path('custody-round.mjs');
const load=p=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(p)));
const nonce=()=>randomBytes(32).toString('hex'); // public exercise identifier only
const disjoint=(a,b)=>a!==b&&!a.startsWith(b+sep)&&!b.startsWith(a+sep);

function trial(which,lhs,rhs){
  assert(['first','second'].includes(which));
  const a=realpathSync(lhs),b=realpathSync(rhs);
  assert(disjoint(a,b)&&disjoint(a,root)&&disjoint(b,root));
  const tip=load(path('../eels/results/'+which+'.json')).terminalHash;
  const comparison=load(path('results/stop-'+which+'.json')).completeViewsSHA256;
  const binding=bindingOf(load(join(a,'roles')));
  const id=nonce(),common=['trial',tip,binding,comparison];
  const guard="const p=process.permission;if(!p||p.has('fs.read',process.env.OTHER)||p.has('child')||p.has('fs.write'))process.exit(81);";
  function invoke(side,op,fields=[],code=0,round=id){
    const [own,other,end]=side==='a'?[a,b,['records',...['blocks','receipts','proofs'].map(x=>join(a,x+'.ndjson'))]]:
      [b,a,['held',join(b,'roles'),join(b,'partial')]];
    const cmd=[process.execPath,'--permission','--allow-fs-read='+root,'--allow-fs-read='+own,
      '--import','data:text/javascript,'+encodeURIComponent(guard),
      cli,op,side,round,...common,...fields,'--',...end];
    const res=spawnSync('unshare',['--user','--map-current-user','--net','--',...cmd],
      {cwd:own,timeout:90000,maxBuffer:512*1024,env:{OTHER:other,PATH:process.env.PATH},
        encoding:'utf8',input:''});
    if(res.status!==code)throw Error('unexpected '+side+' '+op+' exit '+res.status);
    if(code===2){assert.equal(res.stdout,'');assert.match(res.stderr,/^INCOMPLETE/);return}
    assert.equal(res.stderr,'');
    return JSON.parse(res.stdout);
  }
  // Four new processes before the exercise cutoff. No endpoint or file
  // controlled by the other side is visible even during preparation.
  const offers=[invoke('a','offer').offer,invoke('b','offer').offer];
  assert.notEqual(offers[0],offers[1]);
  const locked=invoke('a','confirm',offers).seal;
  assert.equal(invoke('b','confirm',offers).seal,locked);
  const challenge=nonce();
  const request=[...offers,locked,challenge];
  const l=invoke('a','answer',request).response,r=invoke('b','answer',request).response;
  assert.notEqual(l,r);
  invoke('b','restore',[...request,r],2);
  invoke('b','restore',[...offers,locked,nonce(),l],2);
  invoke('b','answer',request,2,nonce());
  invoke('a','confirm',offers.slice().reverse(),2);
  const x=invoke('a','restore',[...request,r]);
  const y=invoke('b','restore',[...request,l]);
  assert.deepEqual(x.recovered,y.recovered);
  assert(x.otherResponseMatches&&y.otherResponseMatches&&x.recovered.privateOutput);
  const {changes,history}=y.recovered;
  const ix=changes.findIndex(row=>row.height===20);
  assert(ix>0);
  const before=changes[ix-1],after=changes[ix];
  assert(before.owner!==after.owner&&+before.Epoch+1===+after.Epoch);
  for(const k of ['Credit','Stake','Direct','Rewards','Pending']){
    assert.equal(before[k],after[k]);assert(BigInt(after[k])>0n);
  }
  assert(history.posts.some(p=>p.Writer===before.owner&&p.Epoch===before.Epoch&&p.Block<20&&after.postIds.includes(p.ID)));
  return {which,scope:'LOCAL_PROSPECTIVE_FAULT_TEST',operators:1,processes:12,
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
    assert.equal(process.argv.length,4);
    const result=['first','second'].map(x=>trial(x,join(process.argv[2],x),join(process.argv[3],x)));
    console.log(JSON.stringify(result,null,2));
  }catch(e){
    console.error('INCOMPLETE. '+(/^unexpected [ab] [a-z]+ exit [0-9]+$/.test(e.message)?
      e.message:'Check isolated readers and both stores.'));
    process.exitCode=2;
  }
}
