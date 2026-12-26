import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {realpathSync,mkdtempDisposableSync,writeFileSync,readFileSync,existsSync,symlinkSync} from 'node:fs';
import {witness} from './custody-witness.mjs';
import {arrival,digest} from './custody-visit.mjs';

const fresh=()=>randomBytes(32).toString('hex');
function fixture(t){
  const dir=mkdtempDisposableSync(join(realpathSync(tmpdir()),'witness-'));
  t.after(()=>dir.remove());
  const file=name=>join(dir.path,name+'.json');
  const save=(key,value)=>{
    const p=file(key);
    writeFileSync(p,JSON.stringify(value),{mode:0o600,flag:'wx'});
    return p;
  };
  const [id,fp,a,b,c,d]=Array.from({length:6},fresh);
  const seal=createHash('sha256').update(JSON.stringify(['caw/next-outage/1','both',id,a,b])).digest('hex');
  const rev=fresh().slice(0,40),kind='example-paths';
  const pair=['a','b'].map((side,n)=>{
    const mode=n?'held':'records';
    return arrival(rev,[side,kind,mode,id,fp],n?d:c,[a,b,seal],{
      matchesEarlierCard:true,checkedPriorAgreement:true,kind,mode,
      temporaryLocationDetected:true,files:n?33:8});
  });
  const sources=pair.map(s=>save(s.side,s));
  const plan=['practice',rev,kind,id,fp,a,b,seal,...sources];
  const now=1_800_000_000_000;
  function step(phase,prior,delta,...args){
    return witness([phase,dir.path,prior,...(phase==='audit'?[]:['100']),...args],()=>now+delta);
  }
  const lock=()=>step('lock','-',0,...plan).nextPin;
  const arm=()=>step('arm',lock(),201,'practice').nextPin;
  const stop=()=>step('stopped',arm(),402,'practice').nextPin;
  const issue=()=>step('issue',stop(),603);
  function reports(challenge){
    const x=fresh(),y=fresh(),result=fresh();
    return pair.map((p,i)=>({type:'private-outcome-1',arrival:p,challenge,
      sent:i?x:y,received:i?y:x,result,totals:[12,8,17,1,2,2,11,12,6]}));
  }
  return {file,save,plan,step,lock,arm,stop,issue,reports,pair,id,fp,a,b,seal,c,d};
}

test('all private phases re-open with separately supplied pins and a redacted final comparison',t=>{
  const f=fixture(t),q=f.issue();
  const reports=f.reports(q.challenge);
  const done=f.step('review',q.nextPin,804,...reports.map((r,i)=>f.save('reply'+i,r)));
  const audit=f.step('audit',done.finalPin,1000);
  assert.deepEqual(audit,done.comparison);
  for(const secret of [f.id,f.fp,f.a,f.b,f.seal,f.c,f.d,f.pair[0].commitment,
    reports[0].sent,reports[0].result,q.nextPin,q.challenge,done.finalPin,f.file('a')]){
    assert(!JSON.stringify(audit).includes(secret));
  }
  assert(audit.reciprocalRepliesMatch&&audit.restoredOutputComparisonMatches&&audit.practice);
  for(const k of ['witnessesClaimed','independentCustody','identityProved','clockAuthenticated',
    'restartProved','builderAbsenceProved','publicFinality','signingEnabled'])assert.equal(audit[k],false);
  assert.throws(()=>f.step('audit',fresh(),1000));
});

test('the witness checks revision, reference, holder order, policy, fields and both roles',t=>{
  const f=fixture(t);
  for(const [i,value] of [[0,'observed'],[1,fresh().slice(0,40)],[2,'trial-paths'],[3,fresh()],
    [4,fresh()],[5,f.b],[6,fresh()],[7,fresh()],[8,f.plan[9]],
    [9,f.save('extra',{...f.pair[1],unexpected:0})],
    [9,f.save('wrong-size',{...f.pair[1],files:34})]]){
    assert.throws(()=>f.step('lock','-',0,...f.plan.with(i,value)));
    assert(!existsSync(f.file('lock')));
  }
  f.lock();
});

test('a builder stop is bracketed strictly after receipt, even with clock uncertainty',t=>{
  const f=fixture(t),p=f.lock();
  assert.throws(()=>f.step('issue',p,1000));
  for(const n of [-1,0,100,200])assert.throws(()=>f.step('arm',p,n,'practice'));
  assert.throws(()=>f.step('arm',p,201,'prior-reopens-observed'));
  const a=f.step('arm',p,201,'practice');
  assert.throws(()=>f.step('stopped',a.nextPin,401,'practice'));
  const b=f.step('stopped',a.nextPin,402,'practice');
  assert.throws(()=>f.step('issue',b.nextPin,602));
  assert(!existsSync(f.file('issue')));
  f.step('issue',b.nextPin,603);
  assert.throws(()=>f.step('issue',b.nextPin,1000));
});

test('cannot replace an earlier record, advance from a wrong pin or reopen a damaged chain',t=>{
  const f=fixture(t),q=f.stop();
  assert.throws(()=>f.step('issue',fresh(),700));
  const p=f.file('lock'),x=JSON.parse(readFileSync(p));
  x.error=99;
  writeFileSync(p,JSON.stringify(x,null,2)+'\n');
  assert.throws(()=>f.step('issue',q,700));
  assert(!existsSync(f.file('issue')));
});

test('unsafe files, duplicate keys and extra command inputs are refused',t=>{
  const f=fixture(t);
  symlinkSync(f.file('b'),f.file('linked'));
  writeFileSync(f.file('duplicate'),'{"side":"b",'+JSON.stringify(f.pair[1]).slice(1),{mode:0o600});
  writeFileSync(f.file('large'),' '.repeat(16385),{mode:0o600});
  for(const k of ['linked','duplicate','large'])
    assert.throws(()=>f.step('lock','-',0,...f.plan.with(9,f.file(k))));
  assert.throws(()=>f.step('lock','-',0,...f.plan,'other'));
  assert(!existsSync(f.file('lock')));
});

test('reports must bind both prior inventories, both directions, comparison, counts and fresh challenge',t=>{
  const f=fixture(t),q=f.issue();
  const [x,y]=f.reports(q.challenge);
  const l=f.save('one',x);
  let i=0;
  for(const bad of [x,{...y,sent:y.received},{...y,sent:fresh()},{...y,received:fresh()},
    {...y,challenge:fresh()},{...y,arrival:{...y.arrival,commitment:fresh()}},
    {...y,result:digest('wrong')},{...y,totals:y.totals.with(0,170)},
    {...y,totals:y.totals.with(8,5)},{...y,unexpected:true}]){
    assert.throws(()=>f.step('review',q.nextPin,805,l,f.save('bad'+i++,bad)));
    assert(!existsSync(f.file('review')));
  }
  f.step('review',q.nextPin,805,l,f.save('two',y));
});

test('the CLI distinguishes touching clock ranges without disclosing witness data',t=>{
  const f=fixture(t);
  const path=fileURLToPath(new URL('custody-witness.mjs',import.meta.url));
  const dir=join(f.file('lock'),'..');
  const call=(stage,prior,...args)=>spawnSync(process.execPath,[path,stage,dir,prior,'60000',...args],
    {encoding:'utf8',timeout:15000});
  const a=call('lock','-',...f.plan);
  assert.equal(a.status,0);
  const p=JSON.parse(a.stdout).nextPin;
  const b=call('arm',p,'practice');
  assert.equal(b.status,2);
  assert.equal(b.stdout,'');
  assert.match(b.stderr,/INCOMPLETE. Clock ranges overlap or touch.*120001 ms/);
  for(const value of [p,dir,f.id,f.fp,f.a,f.b])assert(!b.stderr.includes(value));
  assert(!existsSync(f.file('arm')));
  const c=call('arm',fresh(),'practice');
  assert.equal(c.status,2);
  assert.equal(c.stdout,'');
  assert.doesNotMatch(c.stderr,/overlap/);
  assert(!existsSync(f.file('arm')));
});
