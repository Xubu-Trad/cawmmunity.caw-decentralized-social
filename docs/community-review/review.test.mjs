import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checked,audit,roundFile} from './review.mjs';
import {terms,characters,distribute,examples} from './choices.mjs';

const info=checked(),r=info.round;
const issue='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/';
const entry=(n,prior=r,props={})=>({round:r,prior,row:'08',scope:'trial',kind:'objection',by:'example-one',
  link:issue+'5#issuecomment-'+(10000000000+n),repliesTo:null,...props});
const note=entry(1);
const one=audit([note],r);
const response=entry(2,one.head,{by:'example-two',kind:'response',repliesTo:note.link});

test('pinned primary files, 16 conflicts, 14 open rule choices, zero approvals',()=>{
  assert.equal(info.openConflicts.length,16);
  assert.equal(info.rows.length,14);
  assert(!one.communityAgreementEstablished&&!one.releaseAuthorized);
  for(const edit of [x=>x.rows.pop(),x=>x.rows[0].trial='AGREED',x=>x.rows[2].permanent='AGREED',
    x=>x.rows[12].conflicts.pop(),x=>x.pinnedSources['r2-message.txt']='f'.repeat(64),
    x=>x.context.push(x.context[0]),x=>x.context[0].link='https://example.com/']){
    const x=JSON.parse(roundFile);
    edit(x);assert.throws(()=>checked(Buffer.from(JSON.stringify(x))));
  }
});

test('support and replies do not cancel an objection or determine acceptance',()=>{
  const two=audit([note,response],r,1,one.head);
  const yes=entry(3,two.head,{kind:'support'});
  const result=audit([note,response,yes],r,2,two.head);
  assert.deepEqual(result.stillFlagged,[note.link]);
  assert(!result.identityChecked&&!result.communityAgreementEstablished&&!result.releaseAuthorized);
  assert.throws(()=>audit([note,{...response,kind:'withdrawal'}],r));
  assert.throws(()=>audit([note,{...response,row:'09'}],r));
  assert.throws(()=>audit([note,{...response,scope:'permanent'}],r));
  const withdrawn={...response,by:note.by,kind:'withdrawal'};
  const updated=audit([note,withdrawn],r,1,one.head);
  assert.deepEqual(updated.stillFlagged,[]);
  assert.equal(updated.entries,2);
  assert.equal(updated.communityAgreementEstablished,false);
  assert.equal(updated.releaseAuthorized,false);
});

test('preserve failed runs, reject stale claims, reordering, deleted history or old evidence as support',()=>{
  const failure={...note,kind:'failure'};
  const result=audit([failure],r);
  assert.throws(()=>audit([failure,{...response,by:note.by,kind:'withdrawal',prior:result.head}],r));
  assert.throws(()=>audit([note,response],r,1,result.head));
  assert.throws(()=>audit([note],r,2,one.head));
  assert.throws(()=>audit([{...note,round:'a'.repeat(64)}],r));
  assert.throws(()=>audit([response,note],r));
  assert.throws(()=>audit([note,{...response,link:note.link}],r));
  assert.throws(()=>audit([{...note,kind:'support',link:JSON.parse(roundFile).context[0].link}],r));
  assert.throws(()=>audit([{...note,kind:'approve'}],r));
});

test('direct and split options conserve total action costs',()=>{
  for(const k of ['post','like','reCAW','follow'])for(const option of ['appendix','direct']){
    const t=terms(k,option);
    assert.equal(BigInt(t.charge),BigInt(t.direct)+BigInt(t.pool));
  }
  assert.equal(terms('like','appendix').direct,'1600');
  assert.equal(terms('like','direct').direct,'2000');
  assert.equal(terms('reCAW','appendix').pool,'2000');
  assert.equal(terms('reCAW','direct').pool,'0');
  assert.throws(()=>terms('unknown','direct'));
});

test('ID exclusion, holder exclusion, carry over repeated fees and zero weight diverge',()=>{
  const {floorByName:a,carryByNameAtStableWeights:series,excludePayerAcrossNames:b,noOtherHolder:c}=examples().postInBaseUnits;
  assert.equal(a.unassigned,'1');
  assert.equal(a.id2,'1666666666666666666666');
  assert.equal(a.id3,'3333333333333333333333');
  assert.equal(b.id2,'0');
  assert.equal(b.id3,'5000000000000000000000');
  assert(!c.settled&&c.charged==='0');
  assert.equal(series.reduce((t,x)=>t+BigInt(x.id2),0n),BigInt(b.id3));
  assert.equal(series[2].nextNumerator,'0');
  for(let i=0n;i<11n;i++)for(let j=0n;j<11n;j++)for(let k=0n;k<13n;k++){
    for(const mode of ['floor-by-name','carry-by-name','carry-by-owner']){
      const row=distribute(k,i,j,mode);
      assert.equal(BigInt(row.id2)+BigInt(row.id3)+BigInt(row.unassigned),BigInt(row.charged));
      if(mode==='carry-by-owner')assert.equal(row.id2,'0');
    }
  }
  assert.throws(()=>distribute(1n,1n,1n,'carry-by-owner',1n));
});

test('Unicode counting examples preserve exact input and make alternatives visible',()=>{
  const x=examples().rawText;
  assert(x.precomposed.scalarLengthOnly&&!x.combining.scalarLengthOnly);
  assert.equal(x.combining.graphemes,420);
  assert.equal(x.combining.afterNFC,420);
  assert.equal(x.joined.scalars,423);
  assert.equal(x.joined.graphemes,141);
  assert.equal(x.astral.utf8Bytes,1680);
  assert.equal(x.windowsLineBreak.scalars,421);
  assert(!characters('').scalarLengthOnly);
  assert.throws(()=>characters('\ud800'));
  assert.deepEqual(examples(),JSON.parse(readFileSync(new URL('example.json',import.meta.url))));
});
