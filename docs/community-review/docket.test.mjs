import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checked,audit} from './review.mjs';
import {readings} from './readings.mjs';
import {start,docket} from './docket.mjs';

const r=checked().round;
const prefix='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109#issuecomment-';
function scenario(){
  const entries=[],files=[];
  function note(kind,by,scope,reply=null){
    const link=prefix+(30000000000+entries.length);
    entries.push({round:r,prior:audit(entries,r).head,row:'08',scope,kind,by,link,repliesTo:reply});
    files.push({html_url:link,login:by,created_at:'2026-12-26T01:00:0'+files.length+'Z',
      body:'local example '+kind+'\r\nOnly for testing.\n'});
    return link;
  }
  const first=note('objection','example-one','trial');
  const no=note('failure','example-two','permanent');
  note('response','example-three','trial',first);
  note('support','example-three','trial');
  note('reproduction','example-two','trial');
  note('abstention','example-four','process');
  return {entries,files,note,first,no};
}
test('all fourteen questions retain the exact two readings and open scope for the process, trial and permanent use',()=>{
  const x=docket();
  assert.deepEqual(x.transcript,start());
  assert.equal(x.rows.length,14);
  assert.equal(new Set(x.rows.flatMap(row=>row.conflicts)).size,16);
  assert(x.rows.every(row=>row.proposal&&row.other&&row.context.length&&row.checks.length===3&&
    row.checks.every(p=>p.status==='OPEN'&&!p.flagged.length&&!p.events.length)));
  for(const k of ['publicBodiesAuthenticated','identityChecked','procedureAgreed',
    'communityAgreementEstablished','releaseAuthorized'])assert.equal(x[k],false);
});
test('an observation cannot become support under a different GitHub path',()=>{
  const {entries}=scenario();
  for(const id of [8081566874,8085423013,8086128820,8086129151,8105551278,8137650932,8149226410,8168943888,8176479049]){
    const e=readings.events.find(row=>row.id===id);
    for(const link of [e.url,e.url.replace('/pull/','/issues/'),e.url.replace('/issues/','/pull/'),prefix+id]){
      assert.throws(()=>audit([{...entries[0],by:e.by,row:e.rows[0],kind:'support',link}],r));
    }
  }
  const x=entries[0];
  assert.throws(()=>audit([x,{...entries[1],link:x.link.replace('/issues/','/pull/')}],r));
});
test('keep a negative result and a minority position separate, including after a response or withdrawal',()=>{
  const {entries,files,note,first,no}=scenario();
  const saved=docket(entries.slice(0,2),files.slice(0,2));
  const now=docket(entries,files,saved.transcript);
  assert.deepEqual(now.unresolved,[first,no]);
  assert.equal(now.priorChecked,true);
  const [process,trial,permanent]=now.rows[7].checks;
  assert.deepEqual(process.events,[6]);
  assert.deepEqual(trial.events,[1,3,4,5]);assert.deepEqual(trial.flagged,[1]);
  assert.deepEqual(permanent.flagged,[2]);
  assert.doesNotMatch(JSON.stringify(now),/Only for testing/);
  note('withdrawal','example-one','trial',first);
  const later=docket(entries,files,now.transcript);
  assert.deepEqual(later.unresolved,[no]);
  assert.equal(later.history[0].kind,'objection');
  assert.equal(later.history[6].repliesTo,first);
  assert(!later.communityAgreementEstablished&&!later.releaseAuthorized);
});
test('unchanged links cannot hide changed text, authors, times, scopes or a shortened record',()=>{
  const {entries,files}=scenario(),prior=docket(entries,files).transcript;
  const copy=structuredClone(files);
  copy[0].body=copy[0].body.replace('\r\n','\n');
  assert.deepEqual(docket(entries,copy,prior).transcript,prior);
  for(const edit of [
    list=>list.pop(),list=>list.reverse(),list=>list[0].body+=' ',
    list=>list[1].login='replacement',list=>list[2].body=' ',
    list=>list[2].created_at='2026-12-25T22:00:00Z',
    list=>list[3].created_at=list[2].created_at,
    list=>list[0].html_url=list[1].html_url,list=>list[3].releaseAuthorized=true
  ]){
    const changed=structuredClone(files);
    edit(changed);
    assert.throws(()=>docket(entries,changed,prior));
  }
  assert.throws(()=>docket(entries.slice(0,4),files.slice(0,4),prior));
  assert.throws(()=>docket(entries,files,{...prior,count:0}));
  assert.throws(()=>docket(entries,files,{...prior,head:'a'.repeat(64)}));
  for(const change of [{row:'09'},{scope:'process'},{kind:'support'}]){
    const single=entries.slice(0,1);
    const old=docket(single,files.slice(0,1)).transcript;
    assert.throws(()=>docket([{...single[0],...change}],files.slice(0,1),old));
  }
});

test('the public index and saved comparison cover the same ordered observations as the docket',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
  const {context}=docket(),saved=JSON.parse(read('readings.checked.json'));
  assert.deepEqual(context,{count:saved.count,head:saved.head});
  assert.equal(context.count,readings.events.length);
  assert.equal(saved.bodiesCompared,context.count);
  assert.equal(saved.round,r);
  assert.equal(saved.priorChecked,true);
  for(const flag of ['trialAgreement','permanentAgreement','operatorIndependenceProved',
    'sourceIdentityAuthenticated','releaseAuthorized'])assert.equal(saved[flag],false);
  assert(read('READINGS.md').includes('['+context.count+' public records](readings.json)'));
  const links=[...read('README.md').matchAll(/\[(\d+) [^\]]+\]\(READINGS\.md\)/g)];
  for(const [,count] of links)assert.equal(Number(count),context.count);
});

test('a failed prerequisite, its rerun and the three recovery reports stay in context only',()=>{
  const {history,rows}=docket();
  assert.deepEqual(history,[]);
  const byId=new Map(readings.events.map(x=>[x.id,x]));
  assert.equal(byId.get(8105551278).earlier,8103512177);
  assert.equal(byId.get(8168943888).earlier,8149226410);
  assert.equal(byId.get(8176479049).earlier,8168943888);
  for(const [row,ids] of [['05',[8137650932,8149226410]],['06',[8137650932,8149226410]],
    ['10',[8149226410,8168943888,8176479049]],['12',[8103512177,8105551278,8155391564,8176479049]],
    ['14',[8125073494,8137603967,8155391564]]]){
    const entry=rows.find(x=>x.id===row);
    for(const id of ids)assert(entry.context.includes(id));
    assert(entry.checks.every(x=>x.status==='OPEN'&&x.events.length===0));
  }
});
