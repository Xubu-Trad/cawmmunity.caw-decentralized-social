import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inventory,readings} from './readings.mjs';

const previous={count:22,head:'c926ea6663e363c5cc615f4287b1f420f4bf2380781ab1f23c703ce3f9de3d9a'};
test('retain the earlier order and every view without counting votes',()=>{
  const result=inventory({previous});
  assert(result.count>=22&&result.priorChecked);
  assert.equal(result.questions,14);
  assert.equal(result.conflictsOpen,16);
  assert.equal(result.bodiesCompared,0);
  for(const k of ['sourceIdentityAuthenticated','operatorIndependenceProved',
    'trialAgreement','permanentAgreement','releaseAuthorized'])assert.equal(result[k],false);
});
test('an earlier understanding cannot be silently rewritten or promoted',()=>{
  for(const change of [d=>d.events.reverse(),d=>d.events.splice(4,1),d=>d.events.splice(2),
    d=>d.events[0].by='other',d=>d.events[3].note+=' changed',d=>d.events[7].kind='support',
    d=>d.events[0].earlier=d.events[2].id,d=>d.events[1].rows.push('15'),
    d=>d.events[0].url=d.events[4].url,d=>d.events[4].url+='?vote=1',
    d=>d.events.at(-1).trial=true,d=>d.scope='approved',d=>d.round='c'.repeat(64)]){
    const data=structuredClone(readings);
    change(data);assert.throws(()=>inventory({data,previous}));
  }
  assert.throws(()=>inventory({previous:{...previous,head:'f'.repeat(64)}}));
});
test('independent record exports must match every author, time, URL and exact body',()=>{
  const data=structuredClone(readings),files=data.events.map((e,i)=>{
    const text='test row '+i+'\n記録';
    e.sha256=createHash('sha256').update(text).digest('hex');
    return {html_url:e.url,user:{login:e.by},created_at:e.at,body:text.replace('\n','\r\n')};
  });
  assert.equal(inventory({data,files}).bodiesCompared,files.length);
  for(const change of [f=>f.pop(),f=>f.reverse(),f=>f[0].body+=' ',f=>f[0].created_at=f[1].created_at,
    f=>f[3].html_url=f[4].html_url,f=>f[0].user.login='other']){
    const copy=structuredClone(files);change(copy);
    assert.throws(()=>inventory({data,files:copy}));
  }
});

test('both appended reports are part of the new checkpoint, including the blocked result',()=>{
  const current={count:24,head:'fb5c76a6d7f1779fb1e3f80d1cdb48ec0c111b96565949227737638404965aa3'};
  assert(inventory({previous:current}).priorChecked);
  for(const change of [d=>d.events.splice(23),d=>d.events[22].note='All checks passed.',
    d=>d.events[23].rows.pop(),d=>d.events[23].earlier=null]){
    const data=structuredClone(readings);
    change(data);
    assert.throws(()=>inventory({data,previous:current}));
  }
});

test('later successful reports cannot remove the initial listener failure or the missing Go checks',()=>{
  const previous={"count":33,"head":"9c1eeb3bc659f6d488e7b3dc64929de1ce9dee88f72a15781f1a3f5fc490d804"};
  assert.equal(inventory({previous}).priorChecked,true);
  for(const id of [8085423013,8086128530,8086128820]){
    const data=structuredClone(readings);
    data.events.find(r=>r.id===id).note='Everyone agreed with the release.';
    assert.throws(()=>inventory({data,previous}));
  }
});

test('custody offers, older pins and partial runs remain observations when the decision record is empty',()=>{
  const previous={count:43,head:'953fd3a70b2fb5c49b9f9dae0797193072cddd55392858f6cc770cfa320322f4'};
  const checked=inventory({previous});
  for(const field of ['operatorIndependenceProved','trialAgreement','permanentAgreement','releaseAuthorized'])
    assert.equal(checked[field],false);
  for(const [id,kind] of [[8092416884,'check'],[8094480274,'check'],[8096946845,'process']]){
    const data=structuredClone(readings),entry=data.events.find(x=>x.id===id);
    assert.equal(entry.kind,kind);
    entry.note='Everyone endorsed the permanent release after the exercise.';
    assert.throws(()=>inventory({data,previous}));
  }
  const missing=structuredClone(readings);
  missing.events=missing.events.filter(x=>x.id!==8094480274);
  assert.throws(()=>inventory({data:missing,previous}));
});

test('a suggested time limit, an example and a reply cannot settle an open rule',()=>{
  const before={count:54,head:'15002f301e71c805c6a03658adac9a70f90a1b5eeee91ccf5ebfa24f2eeba514'};
  const now={count:57,head:'fad0255561f564cf3932ea0f882c71c13c309c048dbe0919e3d8a27ae63c61bf'};
  for(const previous of [before,now]){
    const result=inventory({previous});
    assert(result.priorChecked);
    assert.equal(result.questions,14);
    assert.equal(result.conflictsOpen,16);
    assert.equal(result.trialAgreement||result.permanentAgreement||result.releaseAuthorized,false);
  }
  const publicDiscussion=[8243645555,8243786934,8243957407];
  assert.deepEqual(readings.events.slice(54,57).map(x=>x.id),publicDiscussion);
  for(const id of publicDiscussion){
    const data=structuredClone(readings);
    data.events.find(x=>x.id===id).note='An elapsed period grants automatic approval.';
    assert.throws(()=>inventory({data,previous:now}));
  }
});

test('a revised proposal supersedes its earlier wording without settling a fee',()=>{
  const previous={count:57,head:'fad0255561f564cf3932ea0f882c71c13c309c048dbe0919e3d8a27ae63c61bf'};
  const held={count:59,head:'c702e45048c12fc9d558bb073b8dc31cf8080c0c0588318af411cafc1aec5e02'};
  for(const kept of [previous,held]){
    const item=inventory({previous:kept});
    assert.equal(item.questions,14);
    assert.equal(item.conflictsOpen,16);
    for(const flag of ['trialAgreement','permanentAgreement','releaseAuthorized'])assert.equal(item[flag],false);
  }
  const [revision,example]=readings.events.slice(57,59);
  assert.deepEqual([revision.id,revision.earlier,revision.kind],[8244383386,8243645555,'correction']);
  assert.deepEqual([example.id,example.earlier,example.kind],[8244492067,8243957407,'status']);
  for(const change of [x=>x.events.splice(57,1),x=>x.events[57].earlier=8243957407,
    x=>x.events[57].note='Silence is sufficient for adoption.',x=>x.events[58].kind='check']){
    const data=structuredClone(readings);
    change(data);assert.throws(()=>inventory({data,previous:held}));
  }
});

test('four outside observations add context without adopting a fee or an archive',()=>{
  const held={count:59,head:'c702e45048c12fc9d558bb073b8dc31cf8080c0c0588318af411cafc1aec5e02'};
  const current={count:63,head:'65c5de7bb4819ebd9707514694a469d94d33f57ac75283fdb1513871bc76340f'};
  for(const previous of [held,current]){
    const view=inventory({previous});
    assert.equal(view.questions,14);
    assert.equal(view.conflictsOpen,16);
    for(const key of ['operatorIndependenceProved','sourceIdentityAuthenticated','trialAgreement',
      'permanentAgreement','releaseAuthorized'])assert.equal(view[key],false);
  }
  const rows=readings.events.slice(59,63);
  assert.deepEqual(rows.map(x=>x.id),[8246366016,8249729942,8250478066,8252139300]);
  assert.equal(rows[3].earlier,rows[0].id);
  assert.deepEqual(rows.map(x=>x.kind),['question','check','check','alternative']);
  for(const change of [d=>d.events.splice(61,1),d=>d.events[60].note='A current starting point is confirmed.',
    d=>d.events[61].note='Independent custody has been demonstrated.',d=>d.events[62].kind='status']){
    const data=structuredClone(readings);
    change(data);assert.throws(()=>inventory({data,previous:current}));
  }
});

test('the January review preserves prior objections without accepting custody, origin or a release',()=>{
  const prior={count:71,head:'b06390514d849ab84e1d22144209e195f658c8eeb958551c0ccd7c036fd84dae'};
  const revision={count:72,head:'638eb96587c7e6fefffc97fe82091ac4317b578a43a37daa89eb192670cf87b2'};
  const note=readings.events[71];
  assert.equal(note.id,8271634188);
  assert.equal(note.earlier,8257669144);
  assert.deepEqual(note.rows,['12','14']);
  for(const previous of [prior,revision]){
    const r=inventory({previous});
    assert.equal(r.questions,14);
    assert.equal(r.conflictsOpen,16);
    for(const flag of ['sourceIdentityAuthenticated','operatorIndependenceProved',
      'trialAgreement','permanentAgreement','releaseAuthorized'])assert.equal(r[flag],false);
  }
  for(const change of [d=>d.events.splice(71,1),d=>d.events[71].earlier=null,
    d=>d.events[71].note='All 32 positions were occupied.']){
    const data=structuredClone(readings);
    change(data);
    assert.throws(()=>inventory({data,previous:revision}));
  }
});

test('reviewing a match, an interrupted save or a translation never certifies completion or adopts a rule',()=>{
  const before={count:63,head:'65c5de7bb4819ebd9707514694a469d94d33f57ac75283fdb1513871bc76340f'};
  const current={count:71,head:'b06390514d849ab84e1d22144209e195f658c8eeb958551c0ccd7c036fd84dae'};
  for(const previous of [before,current]){
    const result=inventory({previous});
    assert.equal(result.priorChecked,true);
    assert.equal(result.questions,14);
    assert.equal(result.conflictsOpen,16);
    for(const field of ['sourceIdentityAuthenticated','operatorIndependenceProved',
      'trialAgreement','permanentAgreement','releaseAuthorized'])assert.equal(result[field],false);
  }
  const records=readings.events.slice(63,71);
  assert.deepEqual(records.map(x=>x.id),[8254307184,8254656348,8255385970,8255906199,
    8256207665,8257669144,8258273905,8258417760]);
  assert.deepEqual(records[6].rows,['04','09','14']);
  assert.equal(records[6].earlier,records[4].id);
  for(const change of [d=>d.events.splice(68,1),d=>d.events[69].note='The fee rule is now settled.',
    d=>d.events[70].note='A matching file establishes a completed save.',
    d=>d.events[63].note='Independent custody is proven by the witness log.']){
    const data=structuredClone(readings);
    change(data);
    assert.throws(()=>inventory({data,previous:current}));
  }
});
