// Rehearsal only. One operator simulates separate stores. No identity,
// possession date, builder outage or public-network trust follows.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {tmpdir,networkInterfaces} from 'node:os';
import {randomBytes} from 'node:crypto';
import {mkdirSync,mkdtempDisposableSync,realpathSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {observer} from './custody-witness-check.mjs';
import {readerFiles} from './custody-reader-files.mjs';
import {rawData,produce,endpoint} from './custody-archive-fixture.mjs';
import {main as reference} from './custody-reference.mjs';
import {main as intake} from './custody-intake.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
const fresh=()=>randomBytes(32).toString('hex');
const privateDir=p=>{mkdirSync(p,{mode:0o700});return p};

// Each new CLI process can read its own evidence and source modules only.
// No original example data, proof fixture, peer's store or network.
// fsync needs an OS write mount for the record step (Node 24).
function isolated(work,holder,op,fields,code=0,input=''){
  const {base,notes,side,options}=holder;
  const solo=['backup-pin','restore-alone','select-alone'].includes(op);
  const record=op==='record',card=!solo&&!['offer','confirm'].includes(op);
  const guard=`
    import {accessSync,constants,existsSync} from 'node:fs';
    import {networkInterfaces} from 'node:os';
    const visible=p=>{try{return existsSync(p)}catch(e){if(e.code==='ERR_ACCESS_DENIED')return false;throw e}};
    const e=process.env;
    if(!visible(e.OWN))process.exit(80);
    if(JSON.parse(e.OTHER).some(visible))process.exit(81);
    if(Object.keys(networkInterfaces()).some(k=>k!=='lo'))process.exit(84);
    if(visible(e.NOTES)!==(e.CARD==='1'))process.exit(85);
    if(e.NEW!=='1'&&(!process.permission||process.permission.has('child')||
      process.permission.has('fs.write')))process.exit(82);
    try{accessSync(e.OWN,constants.W_OK);process.exit(83)}
    catch(e){if(!['EACCES','EROFS','ERR_ACCESS_DENIED'].includes(e.code))throw e}
  `;
  const child=spawnSync('bwrap',['--unshare-user','--unshare-net','--unshare-pid',
    '--die-with-parent','--new-session','--ro-bind','/usr/lib','/usr/lib',
    '--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64','--ro-bind',process.execPath,'/node',
    '--dev','/dev','--proc','/proc',...readerFiles.flatMap(p=>['--ro-bind',p,p]),
    '--ro-bind',base,base,...(card?[record?'--bind':'--ro-bind',notes,notes]:[]),
    '--chdir',base,'--remount-ro','/','--','/node',
    ...(record?[]:['--permission',...readerFiles.map(p=>'--allow-fs-read='+p),
      '--allow-fs-read='+base,...(card?['--allow-fs-read='+notes]:[])]),
    '--import','data:text/javascript,'+encodeURIComponent(guard),
    here('custody-holder.mjs'),op,solo?'solo':side,...options,...fields],
    {env:{PATH:'/usr/bin:/bin',OWN:base,NOTES:notes,CARD:card?'1':'0',NEW:record?'1':'0',
      OTHER:JSON.stringify([...work.blocked,work[side==='a'?'b':'a'].base,work[side==='a'?'b':'a'].notes])},
      input,encoding:'utf8',maxBuffer:512*1024,timeout:120000});
  if(child.status!==code)throw Error('unexpected '+side+' '+op+' exit '+child.status);
  if(code===2){assert.equal(child.stdout,'');assert.match(child.stderr,/^INCOMPLETE/);return}
  assert.equal(child.stderr,'');
  const x=JSON.parse(child.stdout);
  assert(!x.independentCustody&&!x.publicFinality&&!x.timeProved);
  return x;
}

async function exercise(work,source,bin,paths,revision){
  const round=fresh(),end=source.end,example=end===12;
  const profile=example?'example':'trial',kind=example?'example-paths':'trial-legacy-zero';
  const roleFile=join(work,'programs');
  writeFileSync(roleFile,JSON.stringify(source.roles),{flag:'wx',mode:0o600});
  const sides=['a','b'],session={blocked:[roleFile,bin,here('example'),...paths]};
  const run=(side,op,args=[],status=0,text='')=>isolated(session,session[side],op,args,status,text);
  const watch=revision?observer(work,session,revision,run):null;
  function enroll(){
    if(watch)for(const k of sides)session[k].backup=run(k,'backup-pin').backupPin;
    const offers=sides.map(k=>run(k,'offer').offer);
    const seal=run('a','confirm',offers).seal;
    assert.equal(run('b','confirm',offers).seal,seal);
    const joined=[...offers,seal];
    for(const k of sides){
      const who=session[k];
      const recorded=run(k,'record',[who.card,...joined]);
      assert(!recorded.persistenceProved&&!recorded.restartProved&&recorded.checkedPriorAgreement);
      assert.equal(recorded.files,k==='a'?8:example?33:209);
      who.keys=[who.card,recorded.privateCardSHA256,...joined];
      who.files=recorded.files;
    }
    for(const k of sides){
      const {keys,base,files}=session[k];
      const other=session[k==='a'?'b':'a'];
      run(k,'reopen',[keys[0],other.keys[1],...joined],2);
      const file=join(base,k==='a'?'.complete':'paths-'+end+'.json'),aside=join(work,'aside');
      renameSync(file,aside);
      try{run(k,'reopen',keys,2)}finally{renameSync(aside,file)}
      const ok=run(k,'reopen',keys);
      assert(ok.matchesEarlierCard&&ok.files===files);
    }
    return joined;
  }
  const initial=await produce(bin,work,source,proofs=>endpoint(source.parts,proofs,async(port,stats)=>{
    const {fingerprint}=await (async()=>{
      const value=await reference(['reference',profile,round,roleFile,'-','--local',port]);
      assert.equal(stats.receipts+stats.storage,0);
      return value;
    })();
    const outcomes=[];
    for(const side of sides){
      const mode=side==='a'?'records':'held',base=join(work,side);
      const notes=privateDir(join(work,'note-'+side)),card=join(notes,'inventory');
      const options=[kind,mode,round,fingerprint,base];
      session[side]={base,notes,side,options,card};
      const args=[kind,mode,round,fingerprint,roleFile,base];
      await endpoint(source.parts,proofs,async(port,stats)=>{
        await assert.rejects(intake(['start',kind,mode,round,fresh(),roleFile,base,port]));
        assert.equal(stats.receipts+stats.storage,0);
        assert(!existsSync(base));
        if(!example&&side==='a'){
          await assert.rejects(intake(['start','trial-paths',mode,round,fingerprint,roleFile,
            join(work,'ordinary-refusal'),port]));
          assert(stats.storage>0&&!existsSync(join(work,'ordinary-refusal','.complete')));
        }
        // A loses one of the later storage replies, B loses the transfer receipt.
        if(side==='a')stats.drop=stats.storage+8;
        else stats.denyReceipt=example?12:20;
        await assert.rejects(intake(['start',...args,port]));
        assert.equal(stats.refused,1);
        if(side==='a')assert(existsSync(join(base,'paths-'+source.points[0]+'.json')));
        await assert.rejects(intake(['reopen',...args]));
      });
      const complete=await endpoint(source.parts,proofs,async(port,stats)=>{
        const x=await intake(['resume',...args,port]);
        assert.equal(stats.refused,0);
        assert.equal(x.additionalStorageRequests,stats.storage);
        assert(x.recheckedFromDisk&&x.separateFingerprintMatched&&!x.selectedNameSent);
        if(side==='a')assert(stats.storage>0&&stats.storage<=6);
        return x;
      });
      const rechecked=await intake(['reopen',...args]);
      assert.equal(rechecked.additionalStorageRequests,0);
      assert(rechecked.offline);
      assert.deepEqual(complete.proofs,rechecked.proofs);
      outcomes.push(complete);
    }
    assert.deepEqual(outcomes[0].proofs,outcomes[1].proofs);
    if(watch)await watch.prepare(port,enroll());
    return outcomes[1];
  }));
  // This is the end of all archive servers and child proof processes.
  if(!watch)enroll();
  let books;
  if(watch){
    // Neither reader sees notes, paired inventory, offer, or a peer answer.
    run('a','restore-alone',[session.b.backup],2);
    books=sides.map(k=>run(k,'restore-alone',[session[k].backup]));
    assert.deepEqual(books[0],books[1]);
    for(const book of books){
      assert.equal(book.accounts.length,2);
      assert.equal(book.posts.length,example?2:3);
      assert(book.handoff.positiveComponentsPreserved&&book.handoff.priorWriterAndPostHeightPreserved);
      assert(!book.peerChecked&&!book.preOutageCustodyProved);
    }
  }
  const challenge=watch?await watch.challenge():fresh();
  const answer=sides.map(k=>run(k,'answer',[...session[k].keys,challenge]).response);
  assert.notEqual(answer[0],answer[1]);
  run('a','restore',[...session.a.keys,challenge,answer[0]],2);
  run('b','restore',[...session.b.keys,fresh(),answer[0]],2);
  const done=sides.map((k,i)=>[...session[k].keys,challenge,answer[1-i]]);
  const x=run('a','restore',done[0]),y=run('b','restore',done[1]);
  assert(x.otherResponseMatches&&y.otherResponseMatches);
  assert.deepEqual(x.recovered,y.recovered);
  // Public fixture labels from invented.py or funded-rehearsal.mjs.
  // Supply them only on stdin after archive shutdown, never on the wire.
  const chosen=run('a','read-name',done[0],0,example?'mist\n':'nightjar\n');
  assert.deepEqual(chosen.recovered,x.recovered);
  if(watch){
    const selected=run('a','select-alone',[session.a.backup],0,example?'mist\n':'nightjar\n');
    assert.deepEqual(selected.selected,x.recovered);
    const account=books[0].accounts.find(s=>s.history.token===x.recovered.history.token);
    assert.deepEqual(account.changes,x.recovered.changes);
  }
  const second=run('b','read-name',done[1],0,example?'fern\n':'daybreak\n');
  assert.notDeepEqual(second.recovered,x.recovered);
  run('a','read-name',done[0],2,'absent\n');
  if(!example){
    assert.equal(x.recovered.changes.length,12);
    assert(x.recovered.changes.some(row=>row.height===20));
  }
  return {case:source.name,scope:x.scope,operators:1,blocks:end,views:x.views,receipts:x.receipts,
    failedReceipts:x.failed,names:x.names,posts:x.posts,restoredChanges:x.recovered.changes.length,
    storage:initial.proofs,files:[session.a.files,session.b.files],interruptedCollectionsResumed:2,
    wrongReferenceStoppedBeforeReceipts:2,missingEvidenceRefused:2,swappedCardsRefused:2,
    reflectedAndStaleRepliesRefused:2,strictPathRefusedOldTrial:example?null:true,
    nameChecksAfterDisconnect:2,choiceSentToSource:false,restoredTransferMatches:true,
    originalAndPeerFilesUnavailable:true,isolatedOfflineReaders:true,separateOperator:false,
    publicFinality:false,signingEnabled:false,realOutageObserved:false,
    ...(watch?{solo:{samePrivateBooks:true,selectedTransferMatches:true,
      wrongBackupRefused:true,notesAndOtherStoreUnavailable:true,livePeerNeeded:false},
      drill:watch.finish(answer)}:{})};
}

export async function exerciseAll(args){
  assert(process.platform==='linux'&&Object.keys(networkInterfaces()).every(x=>x==='lo'));
  let revision;
  if(args[0]==='--witness'){
    [,revision]=args.splice(0,2);
    assert(/^[a-f0-9]{40}$/.test(revision));
  }
  const [mode,cmd,...paths]=args;
  assert(mode==='example'?paths.length===0:mode==='local'&&paths.length===2);
  const results=[];
  for(const name of mode==='example'?['example']:['first','second']){
    const dir=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-intake-'));
    try{
      results.push(await exercise(dir.path,rawData(name,...paths),realpathSync(cmd),paths.map(p=>resolve(p)),revision));
    }finally{dir.remove()}
  }
  return results;
}
try{console.log(JSON.stringify(await exerciseAll(process.argv.slice(2)),null,2))}
catch(e){
  console.error('INCOMPLETE. '+(/^unexpected [ab] [a-z-]+ exit [0-9]+$/.test(e.message)?
    e.message:'Use isolated loopback, bubblewrap, the locked Go fixture and complete local inputs.'));
  process.exitCode=2;
}
