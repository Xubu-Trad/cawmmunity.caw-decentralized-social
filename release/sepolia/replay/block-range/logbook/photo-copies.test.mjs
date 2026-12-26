import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes,encode,rebuild} from './range-reader.mjs';
import {references,record,readCopy,compare} from './photo-copies.mjs';
import {photoExample,sampleJPEG,sampleTip} from './photo-example.mjs';
import {attend,reopen,context,stage,recordPin,answer,reveal} from './range-pair.mjs';
import {issue,corroborate,restoredJournal} from './replacement-core.mjs';
import {reversed} from './photo-setup.mjs';
import {project} from './reading-model.mjs';
import {render} from './reading.mjs';
import {journalJPEG} from '../../../../../integration/local-console/registration/post-media.mjs';

const {held,settings,round,reference,seal}=photoExample();
const raw=bytes(seal),jpeg=bytes(sampleJPEG),absent='fa'.repeat(32);
const make=n=>n.toString(16).padStart(64,'0');
const fresh=files=>rebuild(files.map(x=>Buffer.from(x)),settings,round,reference);
const reverse=reversed(held);
const pair=(role,before,after,second='absent')=>{
  const value=status=>record(raw,role,[[jpeg,1,status],[absent,1,second]]);
  const now=value(after),data=encode(value(before));
  return {past:readCopy(data,bytes(data),now),now};
};

test('14-block Journal agrees with the Python control and two ordinary reply encodings',()=>{
  assert.equal(JSON.parse(held[1].toString().trim().split('\n').at(-1)).hash,sampleTip);
  assert.equal(jpeg,'2b37f5746839d56543ef0ed9b76080956b532dcd58e72b84df303a574a80cc17');
  assert(journalJPEG(sampleJPEG));
  const a=fresh(held),b=fresh(reverse);
  assert.equal(a.report.receiptCount,21);assert.equal(a.report.terminalSlots,39);
  assert.equal(a.report.posts,3);assert.equal(a.report.positiveFiveComponentTransfers,1);
  assert.equal(a.report.selectedNameRequested,false);
  assert.notEqual(bytes(encode(b.receipt)),raw);
  assert.equal(a.receipt.result,b.receipt.result);
  assert.deepEqual(a.book,b.book);
  assert.deepEqual(references(a.book),[[jpeg,1],[absent,1]]);
  for(const parts of [held,reverse]){
    for(let i=0;i<parts.length;i++){
      const bad=parts.slice();
      bad[i]=bad[i].subarray(0,i===0?0:bad[i].indexOf(10));
      assert.throws(()=>fresh(bad));
    }
  }
});

test('two frozen answers and a lost station can reproduce the Journal without recovering pictures',()=>{
  const copies=[held,reverse],log=[],pins=[];
  const x={mode:'practice',revision:'c'.repeat(40),height:14,round,reference,pins};
  const plan=context(x.mode,x.revision,x.height,round,reference);
  const append=data=>{
    const r=stage(log,plan,1800000000000+1000*log.length,25,data);
    log.push(r);pins.push(recordPin(r));
  };
  const stations=copies.map((files,i)=>[plan,i?'b':'a',bytes(encode(fresh(files).receipt)),make(51+i),make(61+i)]);
  append(stations.map(s=>attend(...s)));
  const ready=stations.map((args,i)=>reopen(...args,make(71+i),x.mode));
  append(ready);append(make(90));append(make(91));
  const results=ready.map((card,i)=>{
    const all=fresh(copies[i]),one=fresh(copies[i]).byName('mist');
    return answer(log,card,all.book,one,make(100+i));
  });
  append(results.map(r=>r.held));
  const frozen=log.slice();
  const openings=results.map((r,i)=>reveal(frozen,ready[i],r));
  append(openings);
  const tickets={witness:issue(x,log),a:corroborate(x,openings[0],'a',frozen),
    b:corroborate(x,openings[1],'b',frozen)};
  const pages=copies.map(files=>{
    const all=fresh(files),local=fresh(files).byName('mist');
    const j=restoredJournal(x,tickets,all.book,local,settings.binding);
    assert(j.reopenedPractice&&j.reopenedComparison&&!j.linked);
    const early=j.posts.find(p=>p.sequence===1),later=j.posts.find(p=>p.sequence===3);
    const payment=j.actions.find(e=>e.kind==='like');
    assert.equal(early.photo,jpeg);assert.equal(later.photo,absent);
    assert.notEqual(early.originalWriter,later.originalWriter);
    assert.equal(early.currentHolder,later.originalWriter);
    assert.equal(payment.recipientAtAction,early.originalWriter);
    assert.equal(payment.recipientNow,later.originalWriter);
    assert.equal(j.credit,'41900'+'0'.repeat(18));assert.equal(j.stake,'100'+'0'.repeat(18));
    assert.equal(j.direct,'1600'+'0'.repeat(18));assert.equal(j.rewards,'5400'+'0'.repeat(18));
    assert.equal(j.pending,'0');
    const other=all.byName('fern'),posts=project(all.book,other,settings.binding).posts;
    assert(posts.some(p=>p.reference==='unchecked'&&!p.replyTo&&p.body.startsWith('↳ 0x')));
    assert.throws(()=>restoredJournal(x,tickets,all.book,other,settings.binding));
    for(const field of ['witness','a','b']){
      assert.throws(()=>restoredJournal(x,{...tickets,[field]:make(73)},all.book,local,settings.binding));
    }
    const page=render(j);
    assert(!page.toString().includes(sampleJPEG.toString('base64')));
    return page;
  });
  assert(pages[0].equals(pages[1]));
});

test('lost, damaged and late bytes stay distinct from retained copies',()=>{
  const first=pair('first','matches','refused');
  const reserve=pair('reserve','matches','matches');
  const late=pair('reserve','absent','matches');
  const result=compare(first,reserve);
  assert.equal(result.coverage,'PARTIAL');
  assert.deepEqual(result.counts,{references:2,distinct:2,firstLost:1,reserveLost:0,
    retainedOnFirst:0,retainedOnReserveOnly:1,seenOnlyAfter:0,unavailable:1,refusedNow:1,missingReferences:1});
  assert.equal(compare(first).counts.unavailable,2);
  assert.equal(compare(first,late).counts.seenOnlyAfter,1);
  assert.equal(compare(first,late).counts.retainedOnReserveOnly,0);
  assert.equal(compare(first,pair('reserve','absent','matches','matches')).coverage,'LATE_BYTES');
  assert.equal(compare(pair('first','matches','matches','matches')).coverage,'ALL_REFERENCES_RECHECKED');
  assert.equal(compare(pair('first','matches','matches'),reserve).counts.retainedOnReserveOnly,0);
  assert.equal(compare(first,pair('reserve','matches','absent')).counts.reserveLost,1);
  const none=record(raw,'first',[]);
  assert.equal(compare({past:none,now:none}).coverage,'NO_REFERENCES');
  const shared=record(raw,'first',[[jpeg,2,'absent']]);
  assert.equal(compare({past:shared,now:shared}).counts.missingReferences,2);
  const aliased=fresh(held).book;
  for(const a of aliased.accounts)for(const p of a.posts??[])p.Body='different\n[image:sha256:'+jpeg+']';
  assert.deepEqual(references(aliased),[[jpeg,3]]);
  aliased.report.posts++;
  assert.throws(()=>references(aliased));
  aliased.report.terminalValuesCompared=false;
  assert.throws(()=>references(aliased));
});

test('counts alone cannot substitute for exact pins, roles, references or list order',()=>{
  const first=pair('first','absent','matches'),before=first.past,rawPacket=encode(before);
  const testPacket=obj=>{const b=encode(obj);assert.throws(()=>readCopy(b,bytes(b),first.now))};
  assert.throws(()=>readCopy(rawPacket,make(77),first.now));
  for(const changed of [{schema:'new'},{receiptSHA256:make(91)},{role:'reserve'},{extra:false},
    {entries:[]},{entries:before.entries.slice().reverse()},{entries:[before.entries[0],before.entries[0]]}]){
    testPacket({...before,...changed});
  }
  for(const change of [[make(1),1,'absent'],['../file',1,'absent'],[jpeg,2,'matches'],[jpeg,1,'available'],
    [jpeg,0,'absent'],[jpeg,0.5,'absent'],[jpeg,256,'absent'],[jpeg,1,'absent',0]]){
    testPacket({...before,entries:[change,before.entries[1]]});
  }
  const tail=Buffer.concat([rawPacket,Buffer.from(' ')]);
  assert.throws(()=>readCopy(tail,bytes(tail),first.now));
  assert.throws(()=>compare(first,first));
  assert.throws(()=>compare(pair('reserve','matches','matches')));
  const max=record(raw,'first',Array.from({length:256},(_,i)=>[make(i),1,'matches']));
  assert.equal(readCopy(encode(max),bytes(encode(max)),max).entries.length,256);
});
