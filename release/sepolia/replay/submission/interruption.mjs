// Public Issue 6 controls only. This reader never connects to a provider,
// loads a wallet, creates an envelope or accepts a route's assertion of cost.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {books,evidence} from './inclusion-rows.mjs';
import {handoff} from './handoff.mjs';
import {impacts,readLog} from './pipe-review.mjs';
import {index,request} from './wallet-pipe.mjs';

export const situations=Object.freeze({
  'no-arrival':['silence','hash',0,null],
  direct:['refusal','hash',0,'deadline-minus-one'],
  'other-first':['timeout','timeout',2,'deadline-minus-one'],
  'at-deadline':['timeout','hash',1,'deadline'],
  late:['silence','hash',1,'deadline-plus-one'],
  'too-late-to-start':['refusal','hash',0,null]
});

export function decodeInterruption(bytes){
  assert(Buffer.isBuffer(bytes)&&bytes.length<=262144,'local log bounds');
  const lines=bytes.toString('utf8').split('\n').filter(x=>x.startsWith('INTERRUPT '));
  assert(lines.length===1,'one local report');
  const data=JSON.parse(lines[0].slice(10));
  assert(Array.isArray(data)&&data.length===168&&lines[0]==='INTERRUPT '+JSON.stringify(data),
    'whole canonical trial');
  return data;
}

export function compare(read,supplied=null){
  // Read each reference once. Validate all four books and the reviewed
  // post/clock pairs before evaluating any submitted report.
  const source=new Map(Object.keys(books).map(n=>[n,Buffer.from(read(n))]));
  const from=n=>source.get(n);
  const state=handoff(from),positions=evidence(from);
  const list=Buffer.from(read('wallet-pipes.json')),approved=index(list);
  const rows=[],expected=[];
  const counts={cases:0,settled:0,reverted:0,unknown:0,lateOrExpired:0,
    direct:0,paired:0,strictReviewAgain:0,matchedRows:0};
  if(supplied!==null)assert(Array.isArray(supplied)&&supplied.length===168);
  for(const {index:i,tx,review,at,end} of approved){
    const q=state.review(tx);
    const {scope,primary}=q;
    assert(q.review===review&&q.earliest===at&&scope.terms.Deadline===end&&scope.deadlineExclusive&&
      scope.chain===31337&&scope.kind&&q.standby.length===0&&scope.terms.ValidAfter<=at&&at+1<end);
    request(list,review,at);
    request(list,review,end-1);
    assert.throws(()=>request(list,review,end));
    for(const first of ['node','go'])for(const [name,[signal,reply,forwarded,axis]] of Object.entries(situations)){
      const firstTry=state.query(state.start(tx),q,at,'first',signal);
      const resumed=state.inspect(structuredClone(firstTry.record),firstTry.held,end-1);
      const last=state.query(resumed,q,end-1,'other',reply);
      const expired=state.inspect(structuredClone(last.record),last.held,end+1);
      for(const s of [firstTry,resumed,last,expired]){
        const x=s.screen;
        assert(x.status==='UNKNOWN'&&x.selected.outcome==='UNKNOWN'&&x.totalGasWei===null&&
          x.afterPrefix===null&&!x.maySign&&!x.mayResend&&!x.maySubmit,'no costs without a held receipt');
      }
      assert.equal(expired.screen.label,'EXPIRED_STILL_UNKNOWN');
      const row={index:i,first,replacement:first==='go'?'node':'go',case:name,signal,reply,
        review:q,forwarded,afterRestart:resumed.screen.label,withoutReceipt:expired.screen.label,
        currentAgeChecked:false,authorityChecked:false,submittedByReader:false,maySubmit:false,
        outcome:'UNKNOWN',receipt:null,impact:null,policy:null};
      if(axis){
        const path='wallet/'+i+'/'+axis;
        const saved=positions.get(path),r=saved.rows[0];
        const screen=state.reopen(expired,end+1,path,0).screen;
        const stamp=end+({'deadline-minus-one':-1,deadline:0,'deadline-plus-one':1})[axis];
        assert.equal(r.at,stamp);
        assert.equal(screen.selected.payer,primary.payer);
        assert.equal(screen.selected.transaction,tx);
        assert.equal(screen.selected.outcome,r.outcome);
        assert.equal(screen.totalGasWei,r.paidWei);
        assert.deepEqual(screen.afterPrefix,r.after);
        assert(!screen.mayResend&&!screen.maySubmit&&BigInt(r.paidWei)>0n);
        if(stamp>=end){
          assert.equal(r.outcome,'REVERTED');
          counts.lateOrExpired++;
        }
        if(r.outcome==='REVERTED'){
          assert.deepEqual(r.after,scope.existing);
          assert.deepEqual([r.chargeAtoms,...r.creditedAtoms,r.dustAtoms],['0','0','0','0']);
          counts.reverted++;
        }else{
          assert.equal(r.outcome,'SETTLED');
          counts.settled++;
        }
        row.receipt={Index:i,At:r.at,Attempt:tx,Payer:primary.payer.toLowerCase(),NativeWei:r.paidWei,
          Charge:r.chargeAtoms,ID2:r.creditedAtoms[0],ID3:r.creditedAtoms[1],Dust:r.dustAtoms,
          Gas:r.gas,Outcome:r.outcome,Duplicate:'REJECTED_OLD_NATIVE_NONCE',
          After:{...r.after,Owners:r.after.Owners.map(x=>x.toLowerCase())}};
        row.outcome=r.outcome;
        row.impact=impacts(q,r);
        row.policy=saved.policy;
        if(saved.policy==='REVIEW_AGAIN')counts.strictReviewAgain++;
        if(name==='direct')counts.direct++;
        if(forwarded===2)counts.paired++;
      }else counts.unknown++;
      const item={Index:i,First:first,Case:name,Review:review,Forwarded:forwarded,Trial:row.receipt};
      if(supplied!==null){
        assert.deepEqual(supplied[counts.cases],item,'unexpected order, review, delivery, charge, recipient or state');
        counts.matchedRows++;
      }
      expected.push(item);rows.push(row);counts.cases++;
    }
  }
  assert.deepEqual([counts.cases,counts.settled,counts.reverted,counts.unknown,counts.lateOrExpired,
    counts.direct,counts.paired],[168,24,88,56,56,28,28]);
  return {summary:{scope:supplied===null?'PINNED_EXAMPLES_ONLY':'MATCHED_LOCAL_INTERRUPTION_ROWS',
    ...counts,walletKinds:['external','contract','delegated'],executionOriginResolved:false,
    actualRelayIndependence:false,finality:false,publicFunds:false,mayConnect:false,
    maySign:false,maySubmit:false,release:false},expected,rows};
}

export function loadReport(path){
  return compare(n=>readFileSync(new URL('./'+n,import.meta.url)),path==='-'?null:readLog(path,decodeInterruption));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [file='-',n,which,service,...extra]=process.argv.slice(2);
    assert(extra.length===0);
    const {summary,rows}=loadReport(file);
    const selected=rows.find(x=>String(x.index)===n&&x.case===which&&x.first===service);
    assert(process.argv.length<=3||process.argv.length===6&&selected);
    console.log(JSON.stringify(selected?{summary,selected}:summary,null,2));
  }catch{
    console.error('INCOMPLETE. Check all 168 local rows and the exact attempt, case and first service.');
    process.exitCode=2;
  }
}
