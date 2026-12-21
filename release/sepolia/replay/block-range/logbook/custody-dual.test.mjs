// Public controls. This is deliberately invented data, not an archive.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempDisposableSync,realpathSync,writeFileSync} from 'node:fs';
import {transcript} from './custody-receipts.mjs';
import {differentArrival,differentContext,differentReport} from './custody-dual.mjs';
import {witness} from './custody-witness.mjs';

const hex=n=>n.toString(16).padStart(64,'0');
const seq=Array.from({length:166},(_,i)=>hex(1000+i));
const fresh=()=>randomBytes(32).toString('hex');
const [ctx,x,y,challenge]=[1,2,3,4].map(hex);

test('the two languages agree on the answer format and every height participates',()=>{
  for(const [role,a,b,expected] of [
    ['body',x,y,'42fd9212200b78fbc09b7f359300a47ab5217887ced50e85e3359ff568d29b73'],['receipts',y,x,'4d73d7f9180cacb41267883ec1f4d855fbe4a26a691fff55bcb527938e3c59a4']]){
    const call=rows=>transcript(role,ctx,a,b,challenge,rows);
    assert.equal(call(seq),expected);
    assert.throws(()=>call(seq.slice(1)));
    for(const i of seq.keys()){
      const rows=seq.slice();rows[i]=hex(2000+i);
      assert.notEqual(call(rows),expected);
    }
    for(const field of [0,1,2,3,4]){
      const args=[role,ctx,a,b,challenge,seq];
      args[field]=field===0?(role==='body'?'receipts':'body'):hex(10);
      assert.notEqual(transcript(...args),expected);
    }
    assert.throws(()=>transcript(role,ctx,a,b,b,seq));
  }
});

function setup(t,policy){
  const folder=mkdtempDisposableSync(join(realpathSync(tmpdir()),'combined-'));
  t.after(()=>folder.remove());
  const place=(name,obj)=>{
    const p=join(folder.path,name);
    writeFileSync(p,JSON.stringify(obj),{mode:0o600,flag:'wx'});
    return p;
  };
  const rev=fresh().slice(0,40),kind='split-'+policy;
  const [round,fp,a,b]=Array.from({length:4},fresh);
  const context=differentContext(rev,kind,round,fp,a,b);
  const arrive=(role,seal)=>differentArrival(rev,policy,role,round,fp,a,b,seal,true);
  const pair=[arrive('receipts',a),arrive('body',b)];
  const cards=pair.map((p,n)=>place('in'+n,p));
  const args=['practice',rev,kind,round,fp,a,b,context,...cards];
  let tick=1_800_000_000_000;
  const step=(cmd,prior,...args)=>witness([cmd,folder.path,prior,...(cmd==='audit'?[]:['2']),...args],
    ()=>tick+=5);
  const issue=()=>{
    const locked=step('lock','-',...args);
    const armed=step('arm',locked.nextPin,'practice');
    const stopped=step('stopped',armed.nextPin,'practice');
    return step('issue',stopped.nextPin);
  };
  function reports(ticket){
    const one=fresh(),two=fresh(),viewResult=fresh();
    return [differentReport(pair[0],ticket,two,{seal:a,privateOutput:true,
      executedViewDigestsMatched:166,sent:one,viewResult,changes:12}),
      differentReport(pair[1],ticket,one,{seal:b,privateOutput:true,
        receiptViewsMatched:166,sent:two,viewResult,changes:12})];
  }
  return {place,step,issue,args,reports,arrive,a,b,cards,pair};
}

for(const policy of ['canonical','retained-zero']){
  test('two archives, one ordered outage comparison, no inferred approval for '+policy,t=>{
    const u=setup(t,policy);
    const {nextPin,challenge}=u.issue();
    const [a,b]=u.reports(challenge);
    const end=u.step('review',nextPin,u.place('a',a),u.place('b',b));
    const v=u.step('audit',end.finalPin);
    assert.deepEqual(v,end.comparison);
    assert.equal(v.receiptViewsComparedToExecution,166);
    assert.equal(v.receiptStorageCompared,false);
    assert.deepEqual(v.executedAccountProofHeights,[170]);
    assert.equal(v.comparedStorageHeights,undefined);
    for(const key of ['independentCustody','witnessesClaimed','identityProved','clockAuthenticated',
      'builderAbsenceProved','publicFinality','signingEnabled'])assert.equal(v[key],false);
    for(const secret of [u.a,u.b,challenge,a.result,a.sent])assert(!JSON.stringify(v).includes(secret));
  });
  test('wrong archive, policy substitution, stale response and a false proof count stop '+policy,t=>{
    const u=setup(t,policy);
    assert.throws(()=>u.arrive('receipts',u.b));
    assert.throws(()=>u.step('lock','-','observed',...u.args.slice(1)));
    for(const index of [1,2,3,4,5,6,7,8,9]){
      const args=u.args.slice();
      args[index]=index===1?fresh().slice(0,40):index===2?'trial-paths':index<8?fresh():u.cards[9-index];
      assert.throws(()=>u.step('lock','-',...args));
    }
    const {nextPin,challenge}=u.issue();
    const [a,b]=u.reports(challenge);
    for(const [i,patch] of [{result:fresh()},{sent:fresh()},{received:fresh()},{challenge:fresh()},
      {totals:[170,166,29,2,2,3,97,170,12]},{type:'private-outcome-1'}].entries()){
      assert.throws(()=>u.step('review',nextPin,u.place('a'+i,a),u.place('b'+i,{...b,...patch})));
    }
  });
}
