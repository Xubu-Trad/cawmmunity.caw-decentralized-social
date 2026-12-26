// Single-operator rehearsal. Copies one history at a time to disposable,
// disjoint locations. It never edits a source directory or publishes a card.
import assert from 'node:assert/strict';
import {join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,mkdtempDisposableSync,realpathSync,writeFileSync,readdirSync,renameSync} from 'node:fs';
import {input} from '../state/state.mjs';
import {bindingOf} from './recover.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';

const here=n=>fileURLToPath(new URL(n,import.meta.url));
const repo=realpathSync(here('../../../../../'));
const load=p=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(p)));
const separate=(x,y)=>x!==y&&!x.startsWith(y+sep)&&!y.startsWith(x+sep);
const fresh=()=>randomBytes(32).toString('hex');
const folder=(d,name)=>{const p=join(d,name);mkdirSync(p,{mode:0o700});return p};
const copy=(from,to)=>writeFileSync(to,input(from),{flag:'wx',mode:0o600});

function check(root,paths,name){
  const [left,right,frames]=paths.map(p=>realpathSync(p));
  const locations=[repo,root,left,right,frames];
  for(const [i,a] of locations.entries())for(const b of locations.slice(i+1))assert(separate(a,b));
  // Avoid one allowed directory being a string prefix of another in Node 24.
  const a=folder(root,'streams'),b=folder(root,'held'),cards={a:folder(root,'note-a'),b:folder(root,'note-b')};
  const raw=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];
  for(const f of raw)copy(join(left,name,f),join(a,f));
  copy(join(right,name,'roles'),join(b,'roles'));
  const retained=folder(b,'partial'),original=join(right,name,'partial');
  for(const f of readdirSync(original)){
    assert(/^(?:\.scope|account-[0-3]\.json|(?:header|receipts)-[1-9][0-9]{0,2}\.json)$/.test(f));
    copy(join(original,f),join(retained,f));
  }
  for(const p of [a,b])for(const n of ['97','170'])copy(join(frames,name+'-'+n+'.json'),join(p,n));
  const tip=load(here('../eels/results/'+name+'.json')).terminalHash;
  const binding=bindingOf(load(join(left,name,'roles')));
  let processes=0;
  const round=fresh();
  const invoke=(side,op,values=[],code=0,pin='-')=>{
    const own=side==='a'?a:b,other=own===a?b:a,notes=cards[side];
    const blocked=[left,right,frames,other,cards[side==='a'?'b':'a']];
    const source=side==='a'?['records',...raw.map(f=>join(a,f))]:['held',join(b,'roles'),retained];
    const params=[side,round,'trial-state',tip,binding,join(own,'97'),join(own,'170'),...values,'--',...source];
    const recording=op==='record',inventory=recording||op==='reopen';
    const dest=join(notes,'private');
    const cli=inventory?[here('custody-inventory.mjs'),op,dest,pin,own]:[here('custody-round.mjs'),op];
    // Node 24 disables fsync under --permission. Give the recorder an OS
    // namespace with its own notes as the only writable application data.
    // On every later read the notes are either absent or also read-only.
    const guard=`
      import {accessSync,constants,existsSync} from 'node:fs';
      const e=process.env, p=process.permission;
      const visible=x=>{
        try{return existsSync(x)}
        catch(err){if(err.code!=='ERR_ACCESS_DENIED')throw err;return false}
      };
      const writable=x=>{
        try{accessSync(x,constants.W_OK);return true}
        catch(err){if(!['EROFS','EACCES','ERR_ACCESS_DENIED'].includes(err.code))throw err;return false}
      };
      if(!visible(e.OWN)||writable(e.OWN)||JSON.parse(e.BLOCK).some(x=>visible(x))||
        visible(e.NOTES)!==(e.SEE==='yes')||
        (e.SEE==='yes'&&writable(e.NOTES)!==(e.NEW==='yes'))||
        (e.NEW!=='yes'&&(!p||p.has('child')||p.has('fs.write'))))process.exit(81);
    `;
    const child=spawnSync('bwrap',['--unshare-user','--unshare-net','--unshare-pid',
      '--die-with-parent','--new-session','--ro-bind','/usr/lib','/usr/lib',
      '--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64','--ro-bind',process.execPath,'/node',
      '--dev','/dev','--proc','/proc','--ro-bind',repo,repo,'--ro-bind',own,own,
      ...(inventory?[recording?'--bind':'--ro-bind',notes,notes]:[]),
      '--chdir',own,'--remount-ro','/','--','/node',
      ...(recording?[]:['--permission','--allow-fs-read='+repo,'--allow-fs-read='+own,
        ...(inventory?['--allow-fs-read='+notes]:[])]),
      '--import','data:text/javascript,'+encodeURIComponent(guard),...cli,...params],
      {cwd:own,env:{PATH:'/usr/bin:/bin',BLOCK:JSON.stringify(blocked),OWN:own,NOTES:notes,
        SEE:inventory?'yes':'no',NEW:recording?'yes':'no'},
        timeout:90000,maxBuffer:512*1024,encoding:'utf8',input:''});
    processes++;
    if(child.status!==code)throw Error('unexpected '+side+' '+op+' exit '+child.status);
    if(code===2){assert.equal(child.stdout,'');assert.match(child.stderr,/^INCOMPLETE/);return}
    assert.equal(child.stderr,'');
    const x=JSON.parse(child.stdout);
    assert(!x.independentCustody&&!x.publicFinality&&!x.timeProved);
    if(inventory)assert(!x.restartProved&&!x.persistenceProved&&!x.outageObserved&&
      !x.challengeIssued&&x.checkedPriorAgreement&&x.matchesEarlierCard===!recording);
    return x;
  };
  const offers=[invoke('a','offer').offer,invoke('b','offer').offer];
  const seal=invoke('a','confirm',offers).seal;
  assert.equal(invoke('b','confirm',offers).seal,seal);
  const frozen=[...offers,seal],stored={};
  for(const k of ['a','b'])stored[k]=invoke(k,'record',frozen);
  assert.equal(stored.a.files,5);
  assert.equal(stored.b.files,207);
  for(const k of ['a','b']){
    const other=stored[k==='a'?'b':'a'];
    invoke(k,'reopen',frozen,2,other.privateCardSHA256);
    const receipt=k==='a'?join(a,'receipts.ndjson'):join(retained,'receipts-20.json');
    const aside=join(root,'aside');
    renameSync(receipt,aside);
    try{invoke(k,'reopen',frozen,2,stored[k].privateCardSHA256)}finally{renameSync(aside,receipt)}
    const reread=invoke(k,'reopen',frozen,0,stored[k].privateCardSHA256);
    assert.equal(reread.files,stored[k].files);
    assert.equal(reread.bytes,stored[k].bytes);
  }
  // Fresh challenge only after both reopen checks. A simulated boundary.
  const challenge=[...frozen,fresh()];
  const one=invoke('a','answer',challenge).response,two=invoke('b','answer',challenge).response;
  const x=invoke('a','restore',[...challenge,two]),y=invoke('b','restore',[...challenge,one]);
  assert(x.otherResponseMatches&&y.otherResponseMatches);
  assert.deepEqual(x.recovered,y.recovered);
  assert(x.views===166&&x.receipts===29&&x.failed===2&&x.names===2&&x.posts===3);
  const rows=x.recovered.changes;
  assert(rows.length===12&&rows.some(row=>row.height===20));
  assert.equal(processes,16);
  return {name,scope:'LOCAL_REOPEN_AND_RESTORE',operators:1,processes,checkedStorageHeights:x.checkedStorageHeights,
    recordsWithFrames:stored.a.files,heldWithFrames:stored.b.files,reopens:2,
    switchedDigestsRefused:2,missingReceiptsRefused:2,reopenedAfterRepair:true,privateResultsMatched:true,
    nameCount:x.names,postCount:x.posts,views:x.views,changes:rows.length,
    peerAndOriginalDirectoriesDenied:true,externalNetworkDisabled:true,
    actualHostRestart:false,builderOutageObserved:false,independentCustody:false,publicFinality:false};
}

try{
  assert(process.argv.length===5&&process.platform==='linux');
  const results=['first','second'].map(name=>{
    const work=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-files-'));
    try{return check(work.path,process.argv.slice(2),name)}finally{work.remove()}
  });
  console.log(JSON.stringify(results,null,2));
}catch(e){
  console.error('INCOMPLETE. '+(/^unexpected [ab] [a-z]+ exit [0-9]+$/.test(e.message)?
    e.message:'Check the three original stores, Node 24 and Linux network namespaces.'));
  process.exitCode=2;
}
