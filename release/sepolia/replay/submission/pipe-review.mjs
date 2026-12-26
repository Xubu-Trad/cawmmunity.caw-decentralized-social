// Reconcile the complete ordered output of the optional Go exercise with
// the pinned Geth/EELS outcomes. The separate question of what was known
// at a lost response is replayed without looking at the outcome file first.
import {readFileSync,openSync,closeSync,constants,fstatSync,readSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {evidence,books} from './inclusion-rows.mjs';
import {handoff} from './handoff.mjs';
import {index,request} from './wallet-pipe.mjs';

const modes=['refuse','silent','empty','lost'];
const signal=['refusal','silence','hash','timeout'];
const cap=256*1024;
export function decodeReport(raw){
  assert(Buffer.isBuffer(raw)&&raw.length<=cap,'bounded local report');
  const s=raw.toString('utf8');
  const lines=s.split('\n').filter(line=>line.startsWith('PIPE '));
  assert(lines.length===1,'one completed pipe exercise required');
  const results=JSON.parse(lines[0].slice(5));
  assert(Array.isArray(results)&&results.length===112&&'PIPE '+JSON.stringify(results)===lines[0],
    'complete canonical ordered results');
  return results;
}
export function impacts(q,r){
  // A wallet address can hold both the charged name and another name.
  // Group the trial-token effects at this observation only. Never deduct
  // a gas expense in wei from a CAW balance.
  const {existing,quoted}=q.scope,charged=existing.Owners[0].toLowerCase();
  const payer=q.primary.payer.toLowerCase();
  const share=existing.Owners.map((w,i)=>({address:w.toLowerCase(),name:i+1,
    before:existing.Credits[i],after:r.after.Credits[i]}));
  const wallets=Array.from(new Set([...share.map(x=>x.address),payer])).map(address=>{
    const accounts=share.filter(v=>v.address===address);
    const delta=accounts.reduce((n,v)=>n+BigInt(v.after)-BigInt(v.before),0n);
    return {address,names:accounts.map(a=>a.name),chargedNameHolder:address===charged,
      networkPayer:address===payer,localTokenChange:String(delta),networkWeiPaid:address===payer?r.paidWei:'0'};
  });
  assert.equal(wallets.reduce((v,w)=>v+BigInt(w.localTokenChange),0n),-BigInt(r.dustAtoms));
  assert.equal(wallets.reduce((v,w)=>v+BigInt(w.networkWeiPaid),0n),BigInt(r.paidWei));
  const back=quoted.recipients.reduce((n,c,i)=>c.holder.toLowerCase()===charged?n+BigInt(r.creditedAtoms[i]):n,0n);
  assert.equal(wallets.find(w=>w.chargedNameHolder).localTokenChange,String(back-BigInt(r.chargeAtoms)));
  return {chargedName:quoted.fromId,chargedAtoms:r.chargeAtoms,sameHolderCreditAtoms:String(back),wallets};
}
export function exercise(read,recent=null){
  const sources=new Map(Object.keys(books).map(n=>[n,Buffer.from(read(n))]));
  const local=n=>sources.get(n),user=handoff(local),positions=evidence(local);
  const file=Buffer.from(read('wallet-pipes.json')),entries=index(file);
  const scenarios=[],trials=[];
  const summary={scope:recent===null?'PRIOR_MEASUREMENTS_ONLY':'MATCHED_LOCAL_ROWS_ONLY',
    envelopes:entries.length,byKind:{},cases:0,settled:0,reverted:0,secondCopy:0,
    forcedDespiteReview:0,refusalAtExpiry:0,comparisonsWithProvidedRows:0,
    publicFunds:false,independentDelivery:false,initialWalletGasResolved:false,
    signingEnabled:false,maySubmit:false,mayRetry:false};
  if(recent!==null)assert(Array.isArray(recent)&&recent.length===112);
  for(const item of entries){
    const {review,tx,index:i,at,end}=item;
    const q=user.review(tx),{scope,primary}=q;
    assert.deepEqual(item,{index:i,review:q.review,tx:q.transaction,at:q.earliest,end:scope.terms.Deadline});
    assert.equal(scope.chain,31337);
    assert.equal(q.standby.length,0);
    const get=suffix=>positions.get('wallet/'+i+'/'+suffix);
    assert.equal(get('original').rows[0].transaction,tx);
    // A refusal to carry an expired envelope cannot prove a past delivery failed.
    assert.throws(()=>request(file,review,end));summary.refusalAtExpiry++;
    summary.byKind[scope.kind]=(summary.byKind[scope.kind]??0)+1;
    for(const first of ['node','go'])for(const [k,mode] of modes.entries()){
      request(file,review,at);
      const sent=user.query(user.start(tx),q,at,'first',signal[k]);
      // Cold restart. Only the original payer and the intact retained
      // record may be checked against the alternative service.
      const restored=user.inspect(JSON.parse(JSON.stringify(sent.record)),sent.held,end-1);
      request(file,review,end-1);
      const reply=user.query(restored,q,end-1,'other','hash');
      for(const p of [sent,restored,reply]){
        assert.equal(p.screen.selected.outcome,'UNKNOWN');
        assert.equal(p.screen.status,'UNKNOWN');
        assert.equal(p.screen.totalGasWei,null);
        assert.equal(p.screen.afterPrefix,null);
        assert.equal(p.screen.mayRetry,false);
        assert.equal(p.screen.maySubmit,false);
      }
      // Only now consult the measurements. The test orders any first
      // delivery before the replacement. This is one possible history.
      const route=mode==='lost'?'original':'deadline-minus-one';
      const a=get(route),r=a.rows[0];
      const match=user.reopen(reply,end-1,'wallet/'+i+'/'+route,0).screen;
      assert.equal(match.selected.payer,primary.payer);
      assert.equal(match.selected.transaction,tx);
      assert.equal(match.selected.outcome,r.outcome);
      assert.equal(match.totalGasWei,r.paidWei);
      assert.deepEqual(match.afterPrefix,r.after);
      const expected={Index:i,At:r.at,Attempt:tx,Payer:primary.payer.toLowerCase(),NativeWei:r.paidWei,
        Charge:r.chargeAtoms,ID2:r.creditedAtoms[0],ID3:r.creditedAtoms[1],Dust:r.dustAtoms,
        Gas:r.gas,Outcome:r.outcome,Duplicate:'REJECTED_OLD_NATIVE_NONCE',
        After:{...r.after,Owners:r.after.Owners.map(x=>x.toLowerCase())}};
      const measured={First:first,Failure:mode,Copies:mode==='lost'?2:1,Trial:expected};
      if(recent!==null){
        assert.deepEqual(recent[summary.cases],measured,'different execution, gas or state');
        summary.comparisonsWithProvidedRows++;
      }
      trials.push(measured);
      scenarios.push({i,first,mode,second:first==='node'?'go':'node',recordedReview:q,
        beforeEvidence:reply.screen.status,requiresAnotherReview:a.policy==='REVIEW_AGAIN',
        byAddress:impacts(q,r),chargesAndEffects:expected});
      summary.cases++;
      if(mode==='lost')summary.secondCopy++;
      if(a.policy==='REVIEW_AGAIN')summary.forcedDespiteReview++;
      if(r.outcome==='SETTLED')summary.settled++;else summary.reverted++;
    }
  }
  return {summary,scenarios,trials};
}
export function readLog(path,decode=decodeReport){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
  try{
    const info=fstatSync(fd);
    assert(info.isFile()&&info.size>0&&info.size<=cap);
    const bytes=Buffer.alloc(info.size);
    let read=0;
    while(read<bytes.length){
      const n=readSync(fd,bytes,read,bytes.length-read,null);
      assert(n>0);
      read+=n;
    }
    const after=fstatSync(fd);
    assert(after.size===info.size&&after.mtimeMs===info.mtimeMs);
    return decode(bytes);
  }finally{closeSync(fd)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [file,num,...extra]=process.argv.slice(2);
    assert(!extra.length);
    const report=file&&file!=='-'?readLog(file):null;
    const {summary,scenarios}=exercise(n=>readFileSync(new URL('./'+n,import.meta.url)),report);
    const rows=num?scenarios.filter(s=>String(s.i)===num):[];
    assert(!num||rows.length===8);
    console.log(JSON.stringify(num?{summary,rows}:summary,null,2));
  }catch{console.error('INCOMPLETE. Check the four files, review list and all 112 exercise results.');process.exitCode=2}
}
