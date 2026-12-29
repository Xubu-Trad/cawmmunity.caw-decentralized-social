// Exercise the existing command line with generated files, never user data.
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync,existsSync,renameSync,lstatSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {render} from '../reading.mjs';
import {hash} from '../../state/trie.mjs';
import {reopenTransfers} from '../transfer-station.mjs';
import {environment,run,session} from './route.mjs';
import {setup,folder,read,remember,storePin} from './inputs.mjs';

// Only publish this fixed step name on failure, never input bytes or paths.
let stage='SETUP';
const capture=(s,mode,port,refuse=false)=>run('range-capture',
  [mode,'block','17',s.parent,s.roles,s.work,port],{refuse});
async function ordinary(s,port,mode){
  const got=await capture(s,mode,port);
  assert.equal(got.accounts,2);
  assert.equal(got.posts,3);
  assert.equal(got.receipts,24);
  assert.equal(got.selectedNameRequested,false);
  assert.equal(got.blocks,17);
  const report=await run('range-reader',['seal','17',s.parent,s.roles,s.round,s.expected,s.archive,s.seal]);
  assert.equal(report.positiveFiveComponentTransfers,2);
  const hash=remember(s.inputs,'ordinary',s.seal);
  s.list=[s.card,s.outside,s.archive,s.seal,hash,s.proofs];
}

async function stops(s,port,mode,refuse=false){
  const t=await run('transfer-station',[mode,...s.list,s.proofWork,port],{refuse});
  if(refuse){assert.ok(!existsSync(s.proofs));return}
  assert.deepEqual(t.earlierHeights,[11,12,15,16]);
  assert.equal(t.selectorToProvider,false);
  assert.ok(mode==='resume'?t.reused>0:t.reused===0);
  await run('transfer-station',['retain',...s.list,s.receipt]);
  s.list.push(s.receipt,remember(s.inputs,'supplement',s.receipt));
  return t.reused;
}
function checked(r){
  assert.deepEqual(r.heights,[11,12,15,16,17]);
  assert.deepEqual(r.checkedSlots,[36,36,39,39,39]);
  assert.equal(r.positiveFiveComponentTransfers,2);
  assert.equal(r.names,2);
  assert.equal(r.receipts,24);
  assert.equal(r.posts,3);
  for(const key of ['selectorToProvider','transactionReplay','transactionAssociation','originAuthenticated','preOutageCustodyProved',
    'independentCustody','builderOutageProved','eligibleForWitness','signingEnabled','publicFinality','release']){
    assert.equal(r[key],false);
  }
}
function compareView(s,file){
  const {result}=reopenTransfers(s.list);
  checked(result.summary);
  const {view,blockTimes}=result.page(()=>'mist'),ps=view.checkpoints;
  const raw=read(file);
  assert.ok(raw.equals(render(view,blockTimes)),'different page contents');
  const html=raw.toString('utf8');
  assert.ok(html.includes("connect-src 'none'")&&html.includes("default-src 'none'"),'offline display');
  const match=/<template id="view">([A-Za-z0-9+/=]+)<\/template>/.exec(html);
  assert.ok(match,'missing page data');
  const displayed=JSON.parse(Buffer.from(match[1],'base64').toString('utf8'));
  // The page keeps the token ID. It does not need a copy of the query.
  assert.ok(displayed.name===hash(Buffer.from('mist'))&&displayed.owner===view.owner,'wrong local selection');
  assert.equal(displayed.posts.length,view.posts.length);
  assert.deepEqual(ps.map(p=>p.epoch),['1','2','2','3','3']);
  for(const n of [0,2]){
    assert.notEqual(ps[n].owner,ps[n+1].owner);
    for(const field of ['credit','stake','direct','rewards','pending']){
      assert.equal(ps[n][field],ps[n+1][field]);assert.ok(BigInt(ps[n][field])>0n);
    }
  }
  assert.equal(ps[4].owner,view.owner);
  assert.ok(view.posts.some(p=>p.originalWriter===ps[0].owner&&p.currentHolder===ps[4].owner));
  assert.ok(view.actions.some(p=>p.recipientAtAction===ps[1].owner&&p.recipientNow===ps[4].owner));
  return view;
}

async function trial(root,interrupt){
  const {config,holders,source}=setup(root);
  stage='CHECK_SOURCE';
  const usable=await run('source-socket',['saved-check',...config]);
  assert.equal(usable.requests,68);
  assert.equal(usable.source,'RETAINED_RESPONSES');
  assert.equal(usable.liveNodeRequired,false);
  assert.equal(usable.priorCustodyProved,false);
  // Altering the reference in a *separate test copy* must not cause a
  // source to open a partial listener, even when every proof is present.
  const wrong=storePin(source,'other-tip','d'.repeat(64));
  const denied=folder(source,'wrong-reference');
  stage='REJECT_DIFFERENT_END';
  await run('source-socket',['saved-serve',...config.slice(0,-1),wrong,denied],{refuse:true});
  assert.ok(!existsSync(join(denied,'reads.sock')));
  const stats=[];
  const marker=hash(Buffer.from('mist')).slice(2);
  for(const [i,s] of holders.entries()){
    const use=(part,cut,fn)=>session(config,folder(source,'socket-'+i+'-'+part),cut,fn);
    const reads=new Set();
    const count=r=>{
      for(const op of r.requests){
        assert.ok(!op.includes(marker),'unnecessary name identifier');
        reads.add(op);
      }
      assert.equal(r.allowed,68);
      return r.calls;
    };
    let calls=0,reused=0;
    if(interrupt&&i===0){
      stage='BREAK_HISTORY';
      calls+=count(await use('break',({calls})=>calls===14,port=>capture(s,'start',port,true)));
      assert.ok(!existsSync(s.archive));
    }
    if(interrupt&&i===1){
      stage='BREAK_STATE';
      const edge=JSON.parse(read(config[0]+'/blocks.ndjson').toString().split('\n')[11]).hash;
      calls+=count(await use('gap',({method,params})=>method==='eth_getProof'&&params[2]?.blockHash===edge,
        async port=>{await ordinary(s,port,'start');await stops(s,port,'start',true)}));
    }
    stage=i===0?'COLLECT_FIRST':'COLLECT_SECOND';
    const done=await use('full',null,async port=>{
      if(!s.list)await ordinary(s,port,interrupt&&i===0?'resume':'start');
      reused=await stops(s,port,interrupt&&i===1?'resume':'start');
    });
    calls+=count(done);
    assert.equal(reads.size,68,'all planned requests');
    assert.equal(calls,interrupt?(i===0?76:73):72);
    assert.equal(reused,interrupt&&i===1?6:0);
    stats.push({calls,distinct:reads.size,reusedProofGroups:reused});
    checked(await run('transfer-station',['check',...s.list]));
  }
  // Every created listener and source process has now exited. These files
  // still live on the same machine, with no claim of a physical outage.
  stage='STOP_TEST_PROCESSES';
  renameSync(source,join(root,'source-closed'));
  assert.ok(!existsSync(source));
  const [a,b]=holders;
  for(const name of ['blocks.ndjson','receipts.ndjson','slots.ndjson']){
    assert.notEqual(lstatSync(join(a.archive,name)).ino,lstatSync(join(b.archive,name)).ino);
  }
  stage='COMPARE_AFTER_STOP';
  const answers=[];
  for(const s of holders){
    const challenge=storePin(s.inputs,'challenge','c'.repeat(64));
    const reply=join(s.base,'reply');
    checked(await run('transfer-station',['answer',...s.list,challenge,reply]));
    answers.push(read(reply));
  }
  assert.ok(answers[0].equals(answers[1]));
  assert.equal(answers[0].length,65);
  stage='OPEN_LOCAL_PAGES';
  const pages=[];
  for(const s of holders){
    const file=join(s.base,'page.html');
    checked(await run('transfer-station',['page',...s.list,file],{input:'mist\n'}));
    pages.push(compareView(s,file));
  }
  assert.deepEqual(pages[0],pages[1]);
  // Lose a proof after commitment. No replacement can come from the peer.
  stage='REJECT_CHANGED_INPUT';
  const altered=[...a.list];
  altered[1]=storePin(a.inputs,'other-reference','d'.repeat(64));
  await run('transfer-station',['check',...altered],{refuse:true});
  stage='REJECT_MISSING_PROOF';
  const missing=join(b.proofs,'slots-12.ndjson');
  renameSync(missing,join(b.base,'set-aside'));
  await run('transfer-station',['check',...b.list],{refuse:true});
  checked(await run('transfer-station',['check',...a.list]));
  console.log(JSON.stringify({scope:'INVENTED_COMMAND_LINE_CHECK_ONLY',interrupted:interrupt,stations:stats,
    history:{blocks:17,names:2,posts:3,receipts:24,positiveFiveComponentTransfers:2,heights:[11,12,15,16,17]},
    sameLocalAnswer:true,wrongSourceEndRefused:true,differentReferenceRefused:true,
    missingProofStoppedOnlyOne:true,providerAskedForName:false,
    independentCustody:false,observedOutage:false,initialTrust:false,signingEnabled:false,release:false}));
}
environment();
assert.equal(process.argv.length,3);
assert.ok(['cli','interrupted'].includes(process.argv[2]));
process.umask(0o077);
const temp=realpathSync(tmpdir());
const root=mkdtempSync(join(temp,'cw-'));
assert.ok(root.startsWith(join(temp,'cw-'))&&realpathSync(root)===root);
try{await trial(root,process.argv[2]==='interrupted')}
catch{
  console.error('Software only · first incomplete step '+stage+' · no custody or outage claim');
  process.exitCode=2;
}
finally{assert.equal(realpathSync(root),root);rmSync(root,{recursive:true})}
