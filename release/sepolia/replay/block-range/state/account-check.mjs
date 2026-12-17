// Read-only instrument. Prints aggregate counts exclusively. A complete stored
// view and an execution result are test oracles, never arguments to the
// selective receiver. Do not upload the private inputs or individual outputs.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {input} from './state.mjs';
import {readState} from './read.mjs';
import {fromTables,fromProofs,fromTrialProofs} from './account.mjs';
import {split,recover} from './pieces.mjs';
import {project,answer} from './project.mjs';
import {start,next,repair} from './plan.mjs';
import {compare} from './compare.mjs';

const encode=rows=>Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join(''));
export function run(frame,headers,points,names){
  const pieces=split(frame),snapshot=project(frame,points,names);
  const {roles,responses,total,retainedZero,raw}=snapshot;
  // Try one shuffled delivery, then two role-based holdings with overlap.
  const left=responses.filter((_,i)=>!(i%2));
  const right=responses.filter((_,i)=>i%2).reverse();
  // Neither side of this second partition has enough roles for a result.
  const partition=x=>Array.isArray(x)?x[1]:x.address;
  const keep=responses.filter(x=>partition(x)!==roles[1][0]);
  const absent=responses.filter(x=>partition(x)===roles[1][0]);
  assert.ok(keep.length&&absent.length);
  const reader=retainedZero?fromTrialProofs:fromProofs;
  const p={...points,name:names[0]};
  assert.throws(()=>recover(headers.concat(pieces.state),p),/missing publication/);
  assert.throws(()=>reader(headers,roles,[encode(keep)],p));
  assert.throws(()=>reader(headers,roles,[encode(absent)],p));
  assert.throws(()=>reader([],roles,[raw],p),/missing header/);
  assert.throws(()=>reader(headers,roles,[raw],{...p,tip:'0x'+'55'.repeat(32)}));
  assert.throws(()=>reader(headers,roles.toReversed(),[raw],p));
  if(retainedZero)assert.throws(()=>fromProofs(headers,roles,[raw],p));
  const planned=[];
  for(const name of names){
    const query={...points,name};
    const full=readState(frame,query);
    const {posts,...owner}=full.account;
    // No post body, receipt, transaction or full storage table is passed
    // into the two path receivers below.
    const table=fromTables([pieces.state,...headers],query);
    const paths=reader(headers,roles,[encode(right),encode(left)],query);
    const repaired=reader(headers,roles,[encode(keep),encode(absent),encode(absent)],query);
    assert.deepEqual(paths,repaired);
    const questions=start(headers,roles,query);
    assert.equal(questions.length,4);
    const first=answer(frame,points,questions);
    // Simulate loss of one complete role. A second response should only
    // disclose the two registry slots to its holder, at the same block.
    const partial=encode(first.responses.filter(x=>partition(x)!==roles[1][0]));
    const missing=repair(headers,roles,[partial],query,{localTrial:!!first.retainedZero});
    assert.equal(missing.length,1);
    assert.deepEqual(missing[0].params,questions[1].params);
    const restored=answer(frame,points,missing);
    const initial=[partial,restored.raw];
    const needed=next(headers,roles,initial,query,{localTrial:!!first.retainedZero});
    const copies=initial.slice();
    let local=first.retainedZero;
    if(needed.length){
      assert.throws(()=>reader(headers,roles,copies,query),/missing holding path/);
      const second=answer(frame,points,needed);
      copies.push(second.raw);
      local+=second.retainedZero;
    }
    assert.deepEqual(repair(headers,roles,copies,query,{localTrial:!!local}),[]);
    if(local)assert.throws(()=>fromProofs(headers,roles,copies,query));
    const asked=(local?fromTrialProofs:fromProofs)(headers,roles,copies,query);
    planned.push({plannedCalls:questions.length+needed.length,rounds:1+Number(!!needed.length),
      sameBlockRepairRequests:missing.length,repairKeys:missing[0].params[1].length,
      paths:asked.checkedSlots,trialOnlyLeaves:local});
    for(const view of [paths,table,asked]){
      assert.equal(view.status,'INCOMPLETE_HISTORY');
      assert.equal(view.checkedPublications,0);
      assert.deepEqual(view.account,owner);
      for(const field of ['walletNonce','walletTokens','pool'])assert.deepEqual(view[field],full[field]);
    }
    assert.equal(paths.checkedSlots,total);
  }
  return {
    point:points.point,end:points.end,headers:points.end-points.point+1,roles:4,
    selections:names.length,planned,uniqueSlots:total,localRetainedZeros:retainedZero,
    ordinaryProofsSufficient:!retainedZero,strictFullHistoryRejectedWithoutPosts:true,
    correctRemedyRestoredEveryView:true,missingRolesRefused:2,wrongTipRefused:true,
    absentHeadersRefused:true,wrongBindingOrderRefused:true,matchedTableAndPaths:true,
    responseBytes:raw.length,tableBytes:pieces.state.length,postBodyBytesUsed:0,
    historyStatus:'INCOMPLETE_HISTORY'
  };
}
const here=fileURLToPath(new URL('../logbook/example/',import.meta.url));
const read=key=>input(join(here,key));
export function check(args){
  const [mode,tip,binding,first,second,headerFile,execution,control]=args;
  let answers;
  if(mode==='example'){
    assert.equal(args.length,1);
    const pins=JSON.parse(read('pins.json'));
    const headers=[read('blocks.ndjson')];
    answers=[11,12].map(point=>run(read(point===11?'before.json':'after.json'),headers,{...pins,point},['mist','fern']));
  }else{
    assert.equal(mode,'trial');assert.equal(args.length,8);
    const headers=[input(headerFile)];
    answers=[97,170].map(point=>{
      const path=point===97?first:second;
      const verified=compare(path,point,170,tip,binding,execution,control);
      assert.ok(verified.allFieldsAgreed);
      const view=JSON.parse(input(execution)).views.find(row=>row.height===point);
      const names=Object.keys(view.names);
      assert.equal(verified.matchedNames,names.length);
      return run(input(path),headers,{point,end:170,tip,binding},names);
    });
  }
  return {scope:mode==='example'?'INVENTED_HOLDINGS':'LOCAL_RETAINED_HOLDINGS',answers,
    source:'PROJECTION_FROM_RETAINED_STATE',noLiveArchiveQueries:true,
    executionComparison:mode==='trial',operatorIndependenceProved:false,tipAuthenticationEstablished:false,
    transferHistoryRecovered:false,publicFinality:false,signingAuthorityRecovered:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    console.log(JSON.stringify(check(process.argv.slice(2)),null,2));
  }catch{
    console.error('INCOMPLETE. Check held example or trial files, block responses and separate anchors.');
    process.exitCode=1;
  }
}
