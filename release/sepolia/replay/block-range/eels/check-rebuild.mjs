// This test driver stages the local captures and compares answers.
// Keep private histories, names and all raw output off public services.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempDisposableSync,readdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {trial,programs} from './check-proof-repair.mjs';
import {file} from '../logbook/private-files.mjs';
import {put,encode} from '../logbook/adopt-fixture.mjs';
import {timeline} from '../logbook/activity.mjs';
import {hash} from '../state/trie.mjs';

const here=path=>fileURLToPath(new URL(path,import.meta.url));
const env=Object.fromEntries(['CAW_EELS_PYTHON','CAW_EELS_SOURCE'].map(k=>[k,process.env[k]]));
function check(t,other,point,isolated,reference){
  const dir=mkdtempDisposableSync(join(tmpdir(),'reconstruction-'));
  try{
    const root=dir.path,folder=join(root,'incoming');
    mkdirSync(folder,{mode:0o700});
    const supply=(name,arr)=>put(join(folder,name+'.ndjson'),encode(arr));
    const drop=name=>unlinkSync(join(folder,name+'.ndjson'));
    const known=reference.views.find(v=>v.height===point);
    const name=Object.keys(known.names).find(x=>hash(Buffer.from(x))===t.ID);
    assert(name&&known.head===t.headers[point-1].hash);
    const input=Buffer.from(name+'\n');
    const invoke=(stage,expect=0)=>{
      const script=here(isolated?'offline-job.mjs':stage==='--plan'?'proof-repair.mjs':'rebuild.mjs');
      const args=[script,stage,root,String(point),'170',t.pins.tip,t.pins.binding];
      const r=spawnSync(process.execPath,args,{cwd:root,env,timeout:240000,maxBuffer:8<<20,
        input:stage==='--trial-name'?input:undefined});
      assert(!r.error&&!r.signal&&r.status===expect);
      assert.deepEqual(readdirSync(root),['incoming']);
      if(expect){
        assert(!r.stdout.length&&/^INCOMPLETE\./.test(r.stderr)&&!/0x|Traceback|ndjson|reconstruction-/.test(r.stderr));
        return;
      }
      assert(!r.stderr.length);
      const report=JSON.parse(r.stdout);
      assert.equal(report.outerReaderIsolated===true,isolated);
      return report;
    };

    const inputs=t.groups.slice(0,point).filter((g,i)=>g.length&&i!==19);
    supply('headers',t.headers.map(h=>({...h,transactions:[]})).reverse());
    const accounts=programs(t,point);
    assert(accounts.length===4&&accounts.every(p=>p.storageProof.length===0));
    supply('accounts',accounts.reverse());
    for(const side of [0,1])supply('part-'+side,inputs.filter((_,k)=>k%2===side).reverse());
    const first=invoke('--plan');
    assert.deepEqual(first.missing,[{block:20,hash:t.headers[19].hash}]);
    invoke('--trial-name',2);
    supply('part-2',[other.groups[19]]);invoke('--trial-summary',2);drop('part-2');
    assert.deepEqual(invoke('--plan'),first);
    supply('part-2',[t.groups[19]]);
    assert.deepEqual(invoke('--plan').missing,[]);
    const {localSelection,outerReaderIsolated,...checked}=invoke('--trial-name');
    assert(checked.replayIsolated===isolated&&checked.point===point&&checked.end===170);
    assert(checked.headersChecked===170&&checked.executedThrough===point&&checked.allBalancesMatched);
    assert(checked.writerAndPostHistoryMatched&&checked.rounds>=1&&checked.programAccountsProved===4);
    assert(checked.receipts===known.transactions&&checked.reverted===known.reverted);
    assert(!checked.suppliedReceipts&&!checked.suppliedStoragePaths&&!checked.suppliedNamesToReplay);
    assert(!checked.signingAuthorityRecovered&&!checked.publicFinality&&!checked.writeEnabled);
    assert(!/0x|holderAtView|Body|ID|accountAddress/.test(JSON.stringify(checked)));
    const v=timeline(t.files,t.pins,point),book=t.book.views.get(point);
    assert.deepEqual(localSelection.activity,v.byName(name));
    assert.deepEqual(checked.counts,v.summary.counts);
    assert.deepEqual(localSelection.transfers,book.transfers.filter(m=>m.ID===t.ID));
    assert.deepEqual(localSelection.pool,book.pool);
    const a=localSelection.activity,b=known.names[name];
    assert.deepEqual([a.token,a.holderAtView,a.epochAtView,a.credit,a.stake,a.earnedDirect,a.rewards,a.pending],
      [t.ID,b.owner,b.Epoch,b.Credit,b.Stake,b.Direct,b.Rewards,b.Pending]);
    assert(a.posts.some(p=>p.token===t.ID&&p.Writer!==a.holderAtView&&p.Block<20));
    return {...checked,transferGapDetected:true,foreignTransferRefused:true,restarted:true,
      privateSelectionMatched:true,originalAttributionPreserved:true,
      holderStillTransferRecipient:a.holderAtView===t.To,summaryContainsNoAddressOrPost:true};
  }finally{dir.remove()}
}

function main(args){
  const isolated=args[0]==='--isolated';
  if(isolated)args.shift();
  assert.equal(args.length,4);
  const [held,a,b,state]=args.map(p=>resolve(p));
  const pair=[trial('first',held,a,state),trial('second',held,b,state)];
  assert.notEqual(pair[0].pins.tip,pair[1].pins.tip);
  const histories=pair.map((t,i)=>{
    const ref=JSON.parse(file(join(state,'reference-'+t.name+'.json')));
    return {fixture:t.name,handoff:t.handoff,checks:[97,170].map(n=>check(t,pair[1-i],n,isolated,ref))};
  });
  return {scope:'LOCAL_RECONSTRUCTION_CHECK',isolated,operatorCount:1,independentCustody:false,
    authenticatedTipProvenance:false,publicFinality:false,activation:false,histories};
}

try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
catch{
  console.error('INCOMPLETE. Check the comparison data, trial pins and local reader environment.');
  process.exitCode=2;
}
