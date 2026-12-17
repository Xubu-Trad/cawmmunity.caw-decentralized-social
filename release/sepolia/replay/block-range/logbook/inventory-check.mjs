// Synthetic and retained-trial instrument only. The operator responds from a
// complete snapshot. No private choices enter the inventory planner or answers.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {input} from '../state/state.mjs';
import {answer} from '../state/project.mjs';
import {compare} from '../state/compare.mjs';
import {reconcile,reconcileTrial} from './reconcile.mjs';
import {requests,trialRequests,verify,verifyTrial} from './inventory.mjs';
import {flags} from './recover.mjs';

const load=key=>input(fileURLToPath(new URL('example/'+key,import.meta.url)));
const count=batch=>batch.reduce((n,r)=>n+r.params[1].length,0);
const encode=rows=>Buffer.from(rows.map(v=>JSON.stringify(v)+'\n').join(''));

export function inventory(files,pins,respond,trial=false){
  const plan=trial?trialRequests:requests;
  const check=trial?verifyTrial:verify;
  const initial=plan(files,[],pins);
  assert.equal(initial.length,4); // two names in these examples
  const {roles,raw,responses}=respond(initial);
  const holder=r=>Array.isArray(r)?r[1]:r.address;
  const surviving=encode(responses.filter(r=>holder(r)!==roles[1][0]));
  const paths=[surviving];
  assert.throws(()=>check(files,paths,pins));
  const repair=plan(files.toReversed(),paths,pins);
  assert.deepEqual(repair.map(x=>x.params),[initial[1].params]);
  const restored=respond(repair).raw;
  paths.push(restored);
  const route=plan(files,paths,pins);
  assert.deepEqual(plan(files,[raw],pins),route);
  if(route.length){
    assert.throws(()=>check(files,paths,pins));
    paths.push(respond(route).raw);
  }
  assert.deepEqual(plan(files,paths,pins),[]);
  const known=new Map();
  for(const {params:[address,slots,block]} of [...initial,...route]){
    assert.deepEqual(block,initial[0].params[2]);
    for(const slot of slots){
      assert.ok(!known.has(address+slot));
      known.set(address+slot,true);
    }
  }
  const report=check(files.toReversed(),paths.toReversed(),pins);
  assert.equal(report.checkedSlots,known.size);
  assert.equal(report.queriedName,false);
  if(trial&&report.retainedZeroRecords)assert.throws(()=>verify(files,paths,pins));
  return {report:{...report,basicPositions:count(initial),rewardPositions:count(route),
    omittedRegistryRefused:true,repairPositions:count(repair),duplicatePositions:0,
    storageBytes:paths.reduce((n,p)=>n+p.length,0)},paths};
}

function run(files,pins,points,frames,reference){
  const answers=[];
  for(const [i,point] of points.entries()){
    const anchor={point,end:pins.end,tip:pins.tip,binding:pins.binding};
    const image=frames[i]();
    const bundle=inventory(files,anchor,questions=>answer(image,anchor,questions),!!reference);
    // The reader now has one complete batch per point. Only now choose
    // individual names. Use no more projected responses in the reader.
    let expected;
    if(reference){
      const {execution,control,snapshots}=reference;
      const checked=compare(snapshots[i],point,pins.end,pins.tip,pins.binding,execution,control);
      assert.ok(checked.allFieldsAgreed);
      expected=JSON.parse(input(execution)).views.find(v=>v.height===point);
      assert.equal(checked.matchedNames,bundle.report.registeredAtPoint);
    }
    const names=expected?Object.keys(expected.names):['mist','fern'];
    assert.equal(names.length,bundle.report.registeredAtPoint);
    const reader=reference?reconcileTrial:reconcile;
    const chosen=new Set();
    for(const name of names){
      const v=reader(files,bundle.paths,{...anchor,name});
      chosen.add(v.account.tokenId);
      assert.equal(v.blockTime,String(1900000000+point));
      assert.ok(v.proof.holdingsMatch);
      if(expected){
        assert.deepEqual(v.account,expected.names[name]);
        assert.equal(v.block,expected.head);
        assert.equal(v.walletTokens,expected.walletTokens);
        assert.equal(v.proof.walletNonceFromStorage,expected.walletNonce);
      }
    }
    assert.equal(chosen.size,names.length);
    answers.push({...bundle.report,offlineChoices:chosen.size,additionalRequestsAfterSelection:0});
  }
  return {scope:reference?'LOCAL_RETAINED_INVENTORY':'INVENTED_INVENTORY',answers,
    projectedHere:true,matchedEarlierExecution:!!reference,...flags};
}

export function exercise(args){
  const [mode,tip,binding,first,second,execution,control,...records]=args;
  if(mode==='example'){
    assert.equal(args.length,1);
    const pins=JSON.parse(load('pins.json'));
    return run(['blocks','receipts','proofs'].map(k=>load(k+'.ndjson')),pins,
      [11,12],[()=>load('before.json'),()=>load('after.json')],null);
  }
  assert.equal(mode,'trial');assert.equal(records.length,3);
  return run(records.map(f=>input(f)),{tip,binding,end:170},[97,170],
    [()=>input(first),()=>input(second)],{execution,control,snapshots:[first,second]});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(exercise(process.argv.slice(2)),null,2));}
  catch{console.error('INCOMPLETE. Check the records, retained paths and independent comparison.');process.exitCode=2;}
}
