// Optional Linux integration. All test data are invented. One operator, no network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,realpathSync,mkdtempDisposableSync,readFileSync,renameSync,writeFileSync,
  chmodSync,linkSync,symlinkSync} from 'node:fs';
import {rawData} from './custody-archive-fixture.mjs';
import {sample,replies} from './custody-sample.mjs';
import {main as disk} from './custody-disk.mjs';
import {main as holder} from './custody-holder.mjs';
import {witness} from './custody-witness.mjs';
import {first} from './custody-first.mjs';

const pin=()=>randomBytes(32).toString('hex');
const put=(p,v)=>writeFileSync(p,v,{flag:'wx',mode:0o600});
const write=(dir,label,v)=>{
  const p=join(dir,label+'.json');
  put(p,JSON.stringify(v,null,2)+'\n');
  return p;
};

test('file-only rehearsal with interrupted hold, earlier pins and a withheld result',{timeout:480000},async t=>{
  const temp=mkdtempDisposableSync(join(realpathSync(tmpdir()),'first-'));
  t.after(()=>temp.remove());
  function folder(name){
    const path=join(temp.path,name);
    mkdirSync(path,{mode:0o700});
    return path;
  }
  const src=rawData('example'),round=pin(),rev=pin().slice(0,40),kind='example-paths';
  const {fingerprint:fp}=await sample(['observer',round]);
  const log=folder('log'),inbox=folder('in'),programs=join(temp.path,'roles');
  put(programs,JSON.stringify(src.roles));
  put(join(inbox,'chain-id.json'),'"0xaa36a7"\n');
  for(const [i,k] of ['blocks','receipts','proofs'].entries())put(join(inbox,k+'.ndjson'),src.raw[i]);
  const rows=[[],[]],respond=replies(src);
  for(let i=0;i<2;i++){
    const q=await disk(['questions',kind,'records',round,fp,programs,inbox]);
    if(q.readyToImport)break;
    for(const {height,requests} of q.next){
      const list=rows[height-11];
      for(const request of requests)list.push(await respond.get(request.params[2].blockHash)(request));
      writeFileSync(join(inbox,'slots-'+height+'.ndjson'),list.map(v=>JSON.stringify(v)+'\n').join(''),
        {mode:0o600});
    }
  }
  const people=[];
  for(const [i,mode] of ['records','held'].entries()){
    const root=join(temp.path,mode),side='ab'[i],dir=folder(side),card=join(dir,'card.json');
    const report=await disk(['start',kind,mode,round,fp,programs,inbox,root]);
    assert.equal(report.networkRequests,0);
    const args=[kind,mode,round,fp,root];
    const {backupPin}=await holder(['backup-pin','solo',...args]);
    const mine=[side,...args],{offer}=await holder(['offer',...mine]);
    people.push({dir,side,card,backupPin,mine,offer});
  }
  const offers=people.map(p=>p.offer);
  const {seal}=await holder(['confirm',...people[0].mine,...offers]);
  const arrivals=[];
  for(const who of people){
    const tail=[...offers,seal];
    const {privateCardSHA256:cardPin}=await holder(['record',...who.mine,who.card,...tail]);
    who.params=[...who.mine,who.card,cardPin,...tail];
    arrivals.push(write(log,who.side+'-arrival',await holder(['attend',...who.params,rev])));
  }
  // Witness timestamps are synthetic in this test. Move the source and
  // program file out of the way. No evidence of independent operation.
  const start=Date.now()-60000;
  const step=(op,prior,ms,...rest)=>witness([op,log,prior,'100',...rest],()=>ms);
  const lock=step('lock','-',start,'practice',rev,kind,round,fp,...offers,seal,...arrivals);
  const arm=step('arm',lock.nextPin,start+1000,'practice');
  renameSync(inbox,join(temp.path,'gone'));
  renameSync(programs,join(temp.path,'moved'));
  const stop=step('stopped',arm.nextPin,start+2000,'practice');
  const {nextPin:issued,challenge:q}=step('issue',stop.nextPin,start+3000);
  for(const [i,who] of people.entries()){
    who.tail=[q,rev,who.backupPin,...who.params];
    const action=['hold',who.dir,issued,...who.tail];
    await assert.rejects(first(['hold',who.dir,issued,q,rev,pin(),...who.params]));
    // Lose a proof during recovery. A repaired copy must still agree with
    // the original inventory and backup pin. No partial first answer.
    const proof=join(who.mine.at(-1),'paths-11.json'),hidden=join(who.dir,'withheld');
    renameSync(proof,hidden);
    await assert.rejects(first(action));
    renameSync(hidden,proof);
    const v=await first(action);
    assert.deepEqual(await first(action),v);
    const secret=join(who.dir,'blind.json'),aside=join(who.dir,'saved');
    renameSync(secret,aside);
    await assert.rejects(first(action));
    renameSync(aside,secret);
    write(log,who.side+'-first',v);
    if(!i)await assert.rejects(first(['freeze',log,issued,'100']));
    await assert.rejects(first(['release',who.dir,issued,pin(),...who.tail]));
  }
  const armFile=join(log,'arm.json'),aside=join(log,'missing-arm');
  renameSync(armFile,aside);
  await assert.rejects(first(['freeze',log,issued,'100']));
  renameSync(aside,armFile);
  const {pairPin}=await first(['freeze',log,issued,'100']);
  await assert.rejects(first(['freeze',log,issued,'100']));
  for(const who of people){
    const path=join(who.dir,'frozen.json');
    const origin=join(log,'frozen.json'),tmp=join(who.dir,'untrusted');
    const action=['release',who.dir,issued,pairPin,...who.tail];
    symlinkSync(origin,path);
    await assert.rejects(first(action));
    renameSync(path,tmp);
    put(path,readFileSync(origin));
    linkSync(path,join(who.dir,'hard-link'));
    await assert.rejects(first(action));
    renameSync(path,tmp+'-copy');
    put(path,readFileSync(origin));
    chmodSync(path,0o640);
    await assert.rejects(first(action));
    chmodSync(path,0o600);
    await assert.rejects(first(['release',who.dir,issued,pin(),...who.tail]));
    await assert.rejects(first(['open',who.dir,issued,pairPin,...who.tail]));
    who.response=(await first(action)).response;
  }
  const reports=[],openings=[];
  for(const [i,who] of people.entries()){
    const r=await holder(['report',...who.params,rev,q,people[1-i].response]);
    reports.push(write(who.dir,'outcome',r));
    openings.push(await first(['open',who.dir,issued,pairPin,...who.tail]));
  }
  const {finalPin}=step('review',issued,Date.now()+1000,...reports);
  const audit=['audit',log,issued,pairPin,finalPin];
  write(log,'a-opening',openings[0]);
  await assert.rejects(first(audit));
  write(log,'b-opening',openings[1]);
  await assert.rejects(first(['audit',log,pin(),pairPin,finalPin]));
  await assert.rejects(first(['audit',log,issued,pin(),finalPin]));
  await assert.rejects(first(['audit',log,issued,pairPin,pin()]));
  const summary=await first(audit);
  assert.equal(summary.beforeExchangeCommitmentsMatched,2);
  assert.equal(summary.practice,true);
  assert.equal(summary.independentCustody,false);
  assert.equal(summary.builderAbsenceProved,false);
  assert.equal(summary.signingEnabled,false);
  assert.equal(summary.names,2);
  assert.equal(summary.posts,2);
});
