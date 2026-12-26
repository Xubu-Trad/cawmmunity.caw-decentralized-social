// Invented role labels and boot marks only. These tests never certify a
// machine, the event times, independent control or a witnessed outage.
import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,bytes,encode} from './range-reader.mjs';
import {edges,visitContext,bootMark,prepareVisit,arrival,lockVisits,
  checkArrivals,response,checkResponses,visitSummary} from './transfer-visit.mjs';

const rev='5'.repeat(40),session=digest('round'),card=digest('observer');
const trial=(view='held names')=>({
  summary:{scope:'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY',through:17,heights:[11,12,15,16,17],
    receipts:24,names:2,posts:3,fundedWriterTransfers:2,positiveFiveComponentTransfers:2,
    checkedSlots:[36,36,39,39,39],selectorToProvider:false,transactionReplay:false,
    independentCustody:false,release:false},
  compare:n=>digest([view,n])
});
function fixture(run='observed',sameBytes=false){
  const context=visitContext(run,rev,session,card);
  const pair=['a','b'].map(side=>{
    const label=sameBytes?'same':side;
    const pre=prepareVisit(side,context,digest('data '+label),digest('inventory '+label),
      bootMark(context,'machine '+side),trial());
    return arrival(run,pre,bootMark(context,'reboot '+side));
  });
  const args=[run,rev,session,card,...pair.map(p=>bytes(encode(p.pre))),'both-before-restart',pair];
  const lock={kind:edges,run,revision:rev,pair,context};
  const challenge=digest('after stop');
  const reports=pair.map(p=>response(p,challenge,trial()));
  return {args,pair,run,context,lock,challenge,reports};
}

test('lock binds two pre-restart records, the outside card and the revision in order',()=>{
  const {args,context}=fixture();
  assert.equal(lockVisits(...args),context);
  for(const [i,v] of [[0,'practice'],[1,'6'.repeat(40)],[2,card],[3,digest('other')],[4,args[5]],
    [5,args[4]],[6,'replacement'],[7,args[7].toReversed()],[7,args[7].slice(0,1)]]){
    assert.throws(()=>lockVisits(...args.with(i,v)));
  }
  const changed=structuredClone(args);
  changed[7][1].pre.archive=digest('later receipt');
  assert.throws(()=>lockVisits(...changed));
});

test('boot reuse can be labeled practice only and identical bytes do not prove distinct custody',()=>{
  const {pair,lock}=fixture('observed',true);
  const [a,b]=pair;
  assert.throws(()=>arrival('observed',a.pre,a.pre.boot));
  const repeated=arrival('practice',a.pre,a.pre.boot);
  assert.throws(()=>checkArrivals({...lock,pair:[repeated,b]}));
  assert.throws(()=>checkArrivals({...lock,pair:[a,arrival('observed',b.pre,a.after)]}));
  checkArrivals(lock);
  const report=visitSummary(lock);
  assert.equal(report.distinctBootMarks,4);
  assert(report.matchingFileCommitments);
  for(const key of ['independentCustody','builderAbsenceProved','identityProved','restartProved',
    'publicFinality','signingEnabled','release','selectedNameCompared'])assert.equal(report[key],false);
});

test('the two openings must cover identical state, slots and every funded handoff',()=>{
  const {pair,lock}=fixture();
  for(const edit of [p=>p.totals[1].pop(),p=>p.totals[1].reverse(),p=>p.totals[6]=0,
    p=>p.totals[7][0]++,p=>p.opening=digest('other'),p=>p.side='a',p=>p.spelling='forbidden']){
    const altered=structuredClone(pair[1]);
    edit(altered.pre);
    assert.throws(()=>checkArrivals({...lock,pair:[pair[0],arrival('observed',altered.pre,altered.after)]}));
  }
});

test('a new challenge and both holder results are mandatory even after two earlier successes',()=>{
  const {pair,lock,challenge,reports}=fixture();
  checkResponses(lock,challenge,reports);
  assert.throws(()=>checkResponses(lock,digest('different challenge'),reports));
  for(const bad of [reports.toReversed(),[reports[0],reports[0]],[reports[0]],[],
    [reports[0],response(pair[1],challenge,trial('a different history'))],
    [reports[0],{...reports[1],account:'private'}],
    [reports[0],{...reports[1],proof:pair[1].pre.opening}]])
    assert.throws(()=>checkResponses(lock,challenge,bad));
});
