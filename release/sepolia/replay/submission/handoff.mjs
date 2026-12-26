// The person who lost a response cannot know the winning gas payer or
// inclusion time in advance. Keep the reviewed envelope independent of the
// eventual branch. Only the pinned local readings can narrow that branch.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {books,evidence} from './inclusion-rows.mjs';
import {practice} from './inclusion.mjs';

const id=(kind,...xs)=>createHash('sha256').update(JSON.stringify(
  ['caw/local-handoff/1',kind,...xs])).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const at=x=>Number.isSafeInteger(x)&&x>=0;
const key=r=>id('record',r);
const claim=(n,row)=>id('measurement',n,row);
const copy=x=>structuredClone(x);
function shape(x,fields){
  assert(x&&Object.getPrototypeOf(x)===Object.prototype&&
    Object.getOwnPropertySymbols(x).length===0,'plain record');
  assert.deepEqual(Object.keys(x),fields.split(' '),'record fields');
}
function book(rows){
  const index=new Map();
  for(const [instance,x] of rows){
    for(const payer of x.scope.payers){
      const tx=payer.transaction;
      if(!index.has(tx))index.set(tx,{scope:x.scope,earliest:x.earliest,possible:[]});
      const r=index.get(tx);
      assert.deepEqual(x.scope,r.scope,'same identifier, different review');
      assert.equal(r.earliest,x.earliest);
      r.possible.push(instance);
    }
  }
  return index;
}
export function handoff(read){
  // Load once. Neither subsequent messages nor choice of transport can
  // replace a file or select a different evidence set mid-session.
  const raw=new Map(Object.keys(books).map(n=>[n,Buffer.from(read(n))]));
  const load=n=>raw.get(n);
  const rows=evidence(load),client=practice(load),index=book(rows);
  function terms(transaction){
    const group=index.get(transaction);
    assert(group,'unrecognized exact envelope');
    const {scope,earliest}=group;
    const primary=scope.payers.find(p=>p.transaction===transaction);
    const standby=scope.payers.filter(p=>p!==primary);
    const review=id('review',books,earliest,scope,primary);
    return {transaction,review,earliest,scope,primary,standby};
  }
  function start(tx){
    const {earliest,review}=terms(tx);
    const record={transaction:tx,review,began:earliest,through:earliest,events:[]};
    return inspect(record,key(record),earliest);
  }
  function inspect(record,held,now){
    shape(record,'transaction review began through events');
    const {transaction,review,began,through,events}=record;
    const q=terms(transaction);
    assert(review===q.review&&began===q.earliest&&digest(held)&&at(now),'review mismatch');
    assert(at(through)&&began<=through&&through<=now,'clock reversed');
    assert(Array.isArray(events)&&events.length<=24&&Object.keys(events).length===events.length,'history limit');
    let time=began,transport=null,returned=null;
    const matched=[];
    let possible=index.get(transaction).possible;
    for(const evt of events){
      shape(evt,'at via tx result');
      assert(at(evt.at)&&evt.at>=time&&evt.at<=through,'clock reversed');
      time=evt.at;
      if(evt.via==='held'){
        assert(digest(evt.result),'measurement');
        possible=possible.filter(k=>rows.get(k).rows.some((r,i)=>r.at<=time&&
          r.transaction===evt.tx&&claim(i,r)===evt.result));
        assert(possible.length,'missing or inconsistent local measurements');
        if(!matched.some(e=>e.tx===evt.tx))matched.push(evt);
      }else{
        assert(evt.tx===transaction&&['first','other'].includes(evt.via)&&
          ['unavailable','refusal','silence','timeout','hash'].includes(evt.result),'different service request');
        assert(evt.via==='first'?transport!=='other':transport!==null,'route order');
        transport=evt.via;
        returned=evt.result;
      }
    }
    assert(held===key(record)&&time<=now,'replaced or stale log');
    // Replay every remaining interpretation. Do not show a prediction,
    // a chosen inclusion time or a payer order while still unresolved.
    let projection=null;
    for(const branch of possible){
      let work=client.begin(branch);
      for(const event of matched){
        work=client.reconcile(work.record,work.held,event.at,branch,event.tx);
      }
      const {trial,policy,observation,duplicate,...state}=work.screen;
      state.clock=now;
      state.deadlineReached=now>=q.scope.terms.Deadline;
      if(projection)assert.deepEqual(state,projection,'ambiguous result');
      projection=state;
    }
    const costs=projection.checks;
    const measured=costs.find(p=>p.transaction===transaction);
    const label=projection.status!=='UNKNOWN'&&projection.complete?'CHECKED_LOCALLY':
      projection.missingEarlierRecord?'EARLIER_RECEIPT_NEEDED':
      projection.status==='LOCAL_SETTLEMENT'?'OTHER_COST_UNKNOWN':
      projection.deadlineReached?'EXPIRED_STILL_UNKNOWN':'WAITING_FOR_EVIDENCE';
    const {terms:t,existing:b}=q.scope;
    const changes=[];
    if(t.OwnerEpoch!==b.Epochs[0])changes.push('OWNERSHIP_PERIOD');
    if(t.ActionNonce!==b.Nonces[0])changes.push('ACTION_NONCE');
    if(now<t.ValidAfter||projection.deadlineReached)changes.push('TIME_WINDOW');
    const screen={...projection,label,selected:measured,otherPayerIsSeparate:q.standby.length>0,
      observedDifferences:changes,authorityRechecked:false,
      service:transport,reply:returned,recheckOnly:true,entireHistoryKnown:false,
      publicFunds:false,mayConnectWallet:false,maySign:false,mayResend:false};
    // Save this updated tip separately even for a quiet, read-only
    // restart. It cannot defeat rollback of both copies by one custodian.
    const next={...record,through:now};
    return copy({record:next,held:key(next),screen});
  }
  // Persist the replacement's *status lookup* disclosure, never signed
  // bytes. Validate even a changed recipient or expiry with the same hash.
  function review(tx){return copy(terms(tx))}
  function append(prior,event){
    const {record}=inspect(prior.record,prior.held,event.at);
    record.events.push(event);
    return inspect(record,key(record),event.at);
  }
  function query(prior,proposed,when,via,result){
    assert(via==='first'||via==='other','service cannot submit a measurement');
    assert.deepEqual(proposed,terms(prior.record.transaction),'fresh review required');
    return append(prior,{at:when,via,tx:proposed.transaction,result});
  }
  // Offline test driver only. branch and position name a held reading.
  // No network response, untrusted receipt, hash or status is accepted.
  function reopen(prior,when,branch,position){
    const item=rows.get(branch);
    assert(item&&Number.isSafeInteger(position)&&position>=0&&position<item.rows.length,'local row');
    const r=item.rows[position];
    return append(prior,{at:when,via:'held',tx:r.transaction,result:claim(position,r)});
  }
  // Both saved records must stand on their own. Reconcile only measurement
  // events. A new carrier's answer never becomes an observation and neither
  // party sets the order of effects, the price or the winning payer.
  function reconcileCopies(left,right,expectedReview,now){
    const opened=[left,right].map(({record,held})=>{
      const saved=inspect(record,held,now);
      assert(saved.record.review===expectedReview,'different independently retained review');
      return saved;
    });
    const {transaction}=opened[0].record;
    assert.equal(opened[1].record.transaction,transaction,'different reviewed envelope');
    const inputs=opened.map(({screen},i)=>({
      head:i===0?left.held:right.held,via:screen.service,result:screen.reply,
      status:screen.label,seen:screen.checks.filter(c=>c.paidWei!==null).map(c=>c.transaction)
    }));
    const meta={scope:'LOCAL_RECEIPT_RECONCILIATION',review:review(transaction),inputs,
      duplicateCopy:left.held===right.held,independentSourcesEstablished:false,submissionPermitted:false,
      releaseAuthorized:false,publicFunds:false,maySign:false,mayConnect:false,maySend:false};
    const items=new Map();
    for(const {record} of opened)for(const e of record.events)if(e.via==='held')
      items.set(e.result,{...e,at:now});
    // A contradiction is different from a missing observation. Do not
    // collapse two individually consistent histories into one ledger.
    const options=index.get(transaction).possible.filter(k=>[...items.values()].every(e=>
      rows.get(k).rows.some((item,i)=>item.transaction===e.tx&&claim(i,item)===e.result)));
    if(!options.length)return {...meta,decision:'CONFLICT',screen:null};
    // This is a derived view only. Keep both input records, their actual
    // observation times and the separate review. No third record is issued.
    const sorted=[...items.values()].sort((a,b)=>a.result<b.result?-1:a.result>b.result?1:0);
    const joined={...opened[0].record,events:sorted};
    const {screen}=inspect(joined,key(joined),now);
    const decision=screen.complete?'COMPLETE_LOCAL_RECORD':screen.missingEarlierRecord?
      'MISSING_EARLIER_RECEIPT':screen.measuredPrefix?'MISSING_OTHER_COST':'NO_RECEIPT';
    return {...meta,decision,screen};
  }
  return {transactions:[...index.keys()],review,start,inspect,query,reopen,reconcileCopies};
}
