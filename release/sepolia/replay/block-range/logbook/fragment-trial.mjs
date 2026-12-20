// Exercise the two retained local trials only. The earlier two-engine results
// and receipt fingerprints must already exist. Never print the recovery data.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempDisposableSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {file} from './private-files.mjs';
import {input} from '../state/state.mjs';
import {collect} from './acquire.mjs';
import {retained} from './retain.mjs';
import {flags,recover,bindingOf} from './recover.mjs';
import {transfer} from './verify.mjs';
import {fingerprint} from './fingerprint.mjs';
import {put,encode} from './adopt-fixture.mjs';
import {fragments} from './fragment-fixture.mjs';

const points=[7,13,17,19,20,25,97,98,99,169,170];
const here=p=>fileURLToPath(new URL(p,import.meta.url));
const control=n=>JSON.parse(input(here(n)));
const sandbox=()=>mkdtempDisposableSync(join(tmpdir(),'caw-rows-'));
const receiver=here('./fragments.mjs');
const read=(name,folder)=>{
  const peers=control('../eels/results/'+name+'.json');
  const baseline=control('./results/stop-'+name+'.json');
  assert.equal(peers.scope,'LOCAL_TWO_EXECUTION_READERS');
  assert.deepEqual(peers.accountViews.map(x=>x.height),points);
  assert.equal(baseline.scope,'LOCAL_ARCHIVE_INTERRUPTION');
  assert.match(baseline.completeViewsSHA256,/^[0-9a-f]{64}$/);
  const raw=file(join(folder,'roles'));
  assert(raw.length<=2048);
  const roles=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),2048);
  const pins={end:170,tip:peers.terminalHash,binding:bindingOf(roles),roles};
  const files=['blocks','receipts','proofs'].map(k=>file(join(folder,k+'.ndjson')));
  // These supplied files are used only to model split custody. The receiver
  // never receives this directory, a whole source, the oracle or a name.
  const archive=fragments({files,options:pins});
  const item=archive.receipts.filter(r=>Number(r.blockNumber)===20);
  assert.equal(item.length,1);
  return {name,pins,archive,transferReceipt:item[0],commitment:baseline.completeViewsSHA256};
};

async function exercise(trial,other,side){
  const {name,pins,archive,transferReceipt,commitment}=trial;
  const local=sandbox();
  try{
    const dest=join(local.path,'received'),history=join(dest,'history');
    const roles=join(local.path,'programs');put(roles,encode([pins.roles]));
    const common=[dest,'170',pins.tip,pins.binding,roles];
    const call=(mode,list,code)=>{
      const p=spawnSync(process.execPath,[receiver,mode,...common,...list],{
        cwd:local.path,env:{},encoding:'utf8',timeout:120000
      });
      assert(!p.error&&!p.signal&&p.status===code);
      if(code!==0)assert(!p.stdout&&p.stderr.startsWith('INCOMPLETE'));
      return p.stdout;
    };
    const plan=()=>call('--plan',[],0).trim().split('\n').map(s=>JSON.parse(s));
    const give=(rows,code)=>{
      const path=join(local.path,'next.ndjson');
      put(path,encode(rows));
      try{return call('--join',[path],code)}finally{unlinkSync(path)}
    };
    for(const i of [side,1-side]){
      const part=archive.sets[i].filter(r=>r!==transferReceipt).reverse();
      give(part,2);assert(!existsSync(history));
    }
    const need=[{block:20,positions:[0],tailUnknown:true}];
    assert.deepEqual(plan(),need);
    // Same number, wrong history. The failed delivery may not change
    // the plan or create a readable history.
    assert.notEqual(transferReceipt.blockHash,other.transferReceipt.blockHash);
    give([other.transferReceipt],2);
    assert.deepEqual(plan(),need);assert(!existsSync(history));
    const done=JSON.parse(give([transferReceipt],0));
    assert(done.reopened&&done.complete&&!done.writeEnabled);
    assert.equal(done.multiReceiptBlocks,0);
    const {files}=await collect([retained(history,pins)],pins);
    const h=recover(files,{...pins,points});
    const handoff=transfer(h,19,20);
    const match=fingerprint(h)===commitment;
    assert(match);
    return {trial:name,first:side,blocks:h.end,receipts:h.receipts,missingOnlyTransfer:true,
      rejectedOtherTrial:true,repairRecords:1,handoff,views:h.views.size,
      allFieldsMatched:match,completeViewsSHA256:commitment};
  }finally{local.remove()}
}
try{
  const args=process.argv.slice(2);
  assert.equal(args.length,2);
  const a=read('first',args[0]),b=read('second',args[1]);
  assert.notEqual(a.commitment,b.commitment);
  const runs=[];
  for(const [trial,other] of [[a,b],[b,a]]){
    for(const side of [0,1])runs.push(await exercise(trial,other,side));
    assert.deepEqual({...runs.at(-1),first:0},runs.at(-2));
  }
  console.log(JSON.stringify({scope:'LOCAL_TRIAL_ROW_REPAIR',oneOperator:true,distinctHistories:2,
    viewsPerHistory:points.length,sourceOrders:2,originalSourcesSuppliedToReceiver:false,
    multiReceiptBlocksInOriginalTrials:0,writeEnabled:false,publicReleaseReady:false,...flags,runs},null,2));
}catch{
  console.error('INCOMPLETE. Check private input directories, retained trial fingerprints and end commitments.');
  process.exitCode=2;
}
