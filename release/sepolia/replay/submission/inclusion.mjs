// Local rehearsal only. In particular, a service's acknowledgement is never
// converted into a measured outcome. The independent input for this exercise
// is a set of previous local measurements at fixed content digests.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {books,evidence} from './inclusion-rows.mjs';

const pin=x=>createHash('sha256').update('caw/inclusion-practice/1\0')
  .update(JSON.stringify(x)).digest('hex');
const second=x=>Number.isSafeInteger(x)&&x>=0;
function layout(x,fields){
  assert(x&&Object.getPrototypeOf(x)===Object.prototype,'plain object');
  assert.deepEqual(Object.keys(x),fields.split(' '),'unexpected record');
}
function verifyClock(at,then){
  assert(second(at)&&at>=then,'local time reversed');
}

// No I/O after loading the four fixed inputs. The test ID selects an
// explicit counterfactual branch, never one picked by the current carrier.
export function practice(read){
  const local=evidence(read);
  function lookup(id){
    assert(typeof id==='string'&&local.has(id),'unknown fixture');
    return local.get(id);
  }
  function initial(id){
    const {scope,earliest}=lookup(id);
    return {instance:id,review:pin({books,id,scope}),at:earliest,events:[]};
  }
  function inspect(record,held){
    layout(record,'instance review at events');
    const {instance:id,events}=record,original=initial(id);
    const {scope,rows,policy,observation,duplicate}=lookup(id);
    assert(record.review===original.review&&record.at===original.at,'prior review');
    assert(Array.isArray(events)&&events.length<=32,'bounded observations');
    let clock=record.at;
    const known=new Map(),contact=new Map();
    for(const e of events){
      layout(e,'at transaction channel value');
      verifyClock(e.at,clock);
      clock=e.at;
      assert(scope.payers.some(p=>p.transaction===e.transaction),'different envelope');
      if(e.channel==='local'){
        const n=rows.findIndex(r=>r.transaction===e.transaction);
        assert(n>=0&&e.at>=rows[n].at&&e.value===pin([id,n,rows[n]]),'contradictory measurement');
        known.set(n,rows[n]);
      }else{
        assert(['first','replacement'].includes(e.channel)&&
          ['unavailable','refusal','silence','timeout','hash'].includes(e.value),'transport only');
        contact.set(e.transaction,e.channel+'/'+e.value);
      }
    }
    assert(held===pin(record),'stale or changed record');
    let prefix=0;
    while(known.has(prefix))prefix++;
    const last=known.get(prefix-1);
    const applied=Array.from({length:prefix},(_,n)=>known.get(n)).find(x=>x.outcome==='SETTLED');
    const complete=rows.length===prefix;
    const status=applied?'LOCAL_SETTLEMENT':complete?'LOCAL_REVERT':'UNKNOWN';
    const checks=scope.payers.map(p=>{
      const i=rows.findIndex(r=>r.transaction===p.transaction),item=known.get(i);
      return {...p,transport:contact.get(p.transaction)??null,
        outcome:item?.outcome??'UNKNOWN',gas:item?.gas??null,
        paidWei:item?.paidWei??null,includedAt:item?.at??null,
        trialChargeAtoms:item?.chargeAtoms??null};
    });
    // Applying a later state over a gap could hide an earlier debit. Payer
    // observations remain individually visible, even when out of order.
    const screen={trial:id,scope,observation,policy,clock,status,
      deadlineReached:clock>=scope.terms.Deadline,duplicate,checks,
      measuredGasWei:known.size===0?null:checks.reduce((n,p)=>n+BigInt(p.paidWei??0),0n).toString(),
      totalGasWei:complete?checks.reduce((n,p)=>n+BigInt(p.paidWei),0n).toString():null,
      chargedAtoms:applied?.chargeAtoms??(complete?'0':null),
      creditedAtoms:applied?.creditedAtoms??(complete?['0','0']:null),
      remainderAtoms:applied?.dustAtoms??(complete?'0':null),
      measuredPrefix:prefix,missingEarlierRecord:known.size>prefix,complete,
      afterPrefix:last?.after??null,nativeAfterPrefix:last?.nativeAfter??null,
      localOnly:true,finalityProved:false,signingEnabled:false,maySubmit:false,mayRetry:false,
      approval:false,independentCustody:false};
    return structuredClone({record,held,screen});
  }
  function begin(id){
    const r=initial(id);
    return inspect(r,pin(r));
  }
  function add(record,held,event){
    const {record:r}=inspect(record,held);
    r.events.push(event);
    return inspect(r,pin(r));
  }
  function hear(record,held,at,transaction,channel,value){
    assert(channel==='first'||channel==='replacement','transport only');
    return add(record,held,{at,transaction,channel,value});
  }
  function reconcile(record,held,at,instance,transaction){
    // A call here represents reopening the separate, pinned book. Never
    // pass an arbitrary carrier response as a locally observed receipt.
    assert(instance===record.instance,'different trial branch');
    const rows=lookup(instance).rows;
    const n=rows.findIndex(row=>row.transaction===transaction);
    assert(n!==-1,'different envelope');
    const value=pin([instance,n,rows[n]]);
    return add(record,held,{at,transaction,channel:'local',value});
  }
  return {trials:[...local.keys()],begin,inspect,hear,reconcile};
}
