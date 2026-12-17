// Operator rehearsal only. Print a compact report, never names, routes,
// cursors, event bodies, proofs, role addresses or account amounts.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {input} from '../state/state.mjs';
import {project} from '../state/project.mjs';
import {compare} from '../state/compare.mjs';
import {reconcile,reconcileTrial} from './reconcile.mjs';
import {flags} from './recover.mjs';

const encode=list=>Buffer.from(list.map(x=>JSON.stringify(x)+'\n').join(''));
const own=row=>Array.isArray(row)?row[1]:row.address;
const proofName='caw/local-position/1';

function proofAt(path,pins,names,reference){
  const expected=reference?.views.find(v=>v.height===pins.point);
  if(reference){
    const r=compare(path,pins.point,pins.end,pins.tip,pins.binding,reference.result,reference.control);
    assert.equal(r.allFieldsAgreed,true);
    assert.equal(r.matchedNames,names.length);
    assert(expected);
  }
  const {roles,responses,retainedZero}=project(input(path),pins,names);
  const registry=responses.filter(row=>own(row)===roles[1][0]);
  const others=responses.filter(row=>own(row)!==roles[1][0]);
  assert(registry.length&&others.length);
  return {roles,missing:encode(others),repair:encode(registry),retainedZero,expected};
}

function inspect(files,pins,heights,names,states,reference){
  const cursors=new Map(),earlier=new Map();
  const answers=[];
  let last;
  for(const [i,point] of heights.entries()){
    const opts={...pins,point};
    const {roles,missing,repair,retainedZero,expected}=proofAt(states[i],opts,names,reference);
    const fetch=retainedZero?reconcileTrial:reconcile;
    const paths=[missing,repair];
    let incoming=0,outgoing=0,after=0;
    for(const name of names){
      const request={...opts,roles,name};
      const old=cursors.get(name)??null;
      assert.throws(()=>fetch(files,[missing],request,old));
      assert.throws(()=>fetch(files,[repair],request,old));
      if(last)assert.throws(()=>last.reader(files,last.paths,request,old));
      if(retainedZero)assert.throws(()=>reconcile(files,paths,request,old));
      const view=fetch(files,paths,request,old);
      assert(view.proof.holdingsMatch&&view.proof.storageAlone==='INCOMPLETE_HISTORY');
      assert.equal(view.position.state,old?'ADVANCED':'FIRST_VIEW');
      assert.equal(view.position.cursor[0],proofName);
      assert.equal(view.point,point);
      assert.equal(view.blockTime,String(1900000000+point));
      assert.equal(view.wallTimeUsed,false);
      assert.equal(view.proof.retainedZeroRecords,retainedZero);
      if(expected){
        assert.deepEqual(view.account,expected.names[name]);
        assert.equal(view.block,expected.head);
        assert.equal(view.proof.walletNonceFromStorage,expected.walletNonce);
        assert.equal(view.walletTokens,expected.walletTokens);
        assert.equal(view.failedThroughPoint,expected.reverted);
        assert.deepEqual(view.pool,{totalCredit:expected.totalCredit,totalStaked:expected.totalStaked,escrow:expected.escrow});
      }
      const paid=view.activity.filter(e=>e.direction==='received');
      incoming+=paid.length;outgoing+=view.activity.length-paid.length;
      for(const event of [...view.activity,...view.ownership]){
        const n=event.height??event.Block;
        assert(n<=point);
        assert.equal(event.blockTime,String(1900000000+n));
      }
      if(old){
        const prev=earlier.get(name);
        const changed=paid.filter(e=>e.height>prev.point);
        assert.equal(view.position.newIncoming,changed.length);
        assert.deepEqual(view.activity.filter(e=>e.height<=prev.point),prev.activity);
        assert.equal(BigInt(view.account.Direct)-BigInt(prev.account.Direct),
          changed.reduce((total,e)=>total+BigInt(e.direct),0n));
        after+=changed.length;
      }
      const again=fetch(files.toReversed(),paths.toReversed(),request,view.position.cursor);
      assert.equal(again.position.state,'UNCHANGED');
      assert.equal(again.position.newIncoming,0);
      assert.deepEqual({...again,position:view.position},view);
      earlier.set(name,view);
      cursors.set(name,view.position.cursor);
    }
    answers.push({height:point,accounts:names.length,actualBlockTimeChecked:true,
      source:retainedZero?'TRIAL_PATHS':'ETH_GET_PROOF',retainedZeroRecords:retainedZero,
      incoming,outgoing,newlyReceived:i?after:null,selectedPathsMatched:true,missingRegistryRejected:true,
      priorStateAtNewPoint:i?'REJECTED':'NO_PRIOR_POINT',samePositionRepeated:true,duplicateNotices:0});
    last={paths,reader:fetch};
  }
  return {scope:reference?'OFFLINE_LOCAL_RECONCILIATION':'INVENTED_RECONCILIATION',
    answers,creditRebuiltFromReceipts:true,accountPathsProjectedLocally:true,
    comparedToEarlierExecution:!!reference,wallTimeUsed:false,networkRequired:false,...flags};
}
const here=fileURLToPath(new URL('example/',import.meta.url));
export function exercise(args){
  const [mode,tip,binding,first,second,execution,control,...archives]=args;
  if(mode==='example'){
    assert.equal(args.length,1);
    const p=JSON.parse(input(join(here,'pins.json')));
    return inspect(['blocks','receipts','proofs'].map(k=>input(join(here,k+'.ndjson'))),
      p,[11,12],['mist','fern'],['before','after'].map(k=>join(here,k+'.json')),null);
  }
  assert.equal(mode,'trial');
  assert.equal(archives.length,3);
  const {views}=JSON.parse(input(execution));
  const names=Object.keys(views.find(v=>v.height===97).names);
  assert.equal(names.length,2);
  return inspect(archives.map(f=>input(f)),{tip,binding,end:170},[97,170],names,
    [first,second],{views,result:execution,control});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(exercise(process.argv.slice(2)),null,2))}
  catch{console.error('INCOMPLETE. Check the pin, paired data and the previous independent execution comparison.');process.exitCode=2;}
}
