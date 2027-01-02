// The edited invitation is a real public case. Only synthetic text exercises
// the raw API parser, so a clone never needs the API or an access token.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {earlyId,publication,samePublication,measure,chronology} from './publication.mjs';
import {compare,entries,stamps,startingRecord} from './order.mjs';

import {choices} from '../crossing/replay.mjs';
import {readFileSync} from 'node:fs';

const first=8119670816;
const file=Buffer.from('synthetic\n');
const pin=createHash('sha256').update(file).digest('hex');
const fake={
  id:first,
  user:{login:'Xubu-Trad',id:172949204},
  created_at:'2026-12-27T11:53:45Z',updated_at:'2026-12-27T11:53:46Z',
  url:'https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/comments/'+first,
  html_url:'https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-'+first,
  issue_url:'https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/115',
  body:'Record \x60'+pin+'\x60',metadata:'discard me'
};
const raw=(changes={})=>Buffer.from(JSON.stringify({...fake,...changes}));
const request=changes=>publication(raw(changes),first);

test('the earlier public example retains no role or account details',()=>{
  const words=['a','b','c'].map(c=>'0x'+c.repeat(64));
  const earlier={id:earlyId,created_at:fake.created_at,updated_at:fake.created_at,
    url:fake.url.replace(first,earlyId),issue_url:fake.issue_url.replace('/115','/82'),
    html_url:fake.html_url.replace('115#','82#').replace(first,earlyId),
    user:undefined,body:words.map(w=>'\x60'+w+'\x60').join(' ')};
  const obtain=m=>publication(raw({...earlier,...m}),earlyId);
  const found=obtain({});
  assert.deepEqual(found.roots,words);
  assert.deepEqual(Object.keys(found),['id','created','updated','bodySha256','roots']);
  assert.deepEqual(obtain({user:{login:'ignored'}}),found);
  assert.throws(()=>obtain({body:earlier.body.repeat(2)}));
  assert.throws(()=>obtain({body:earlier.body.replace(words[0],words[1])}));
  assert.throws(()=>obtain({issue_url:fake.issue_url}));
  assert.throws(()=>samePublication(raw({...earlier,body:earlier.body+'!'}),found));
});

test('an outside report can contradict this history even when it is too old to start from',()=>{
  const mark=JSON.parse(readFileSync(new URL('public-records.json',import.meta.url)))[0];
  assert.deepEqual(startingRecord(),{id:earlyId,first:11840320,slot:11840384,block:12380003,
    reportedAgesSeconds:[7494,6726],recent:false,originAuthenticated:false,independentTimeProved:false});
  assert.throws(()=>startingRecord({...mark,updated:mark.updated+1}));
  for(const [i,k] of [2,4,5].entries()){
    // Even replacing the command-line value to agree with the wrong
    // publication cannot override the retained headers.
    const other='0x'+'7'.repeat(64);
    assert.throws(()=>startingRecord(mark,choices.with(k,other)));
    assert.throws(()=>startingRecord({...mark,roots:mark.roots.with(i,other)},choices.with(k,other)));
  }
  for(const k of [0,1,3,6])assert.throws(()=>startingRecord(mark,choices.with(k,'1')));
  const time=mark.updated-6400;
  assert.throws(()=>startingRecord({...mark,created:time,updated:time},choices.with(6,String(time))),/live window/);
});

test('read only the reported dates and checksums, without author or text',()=>{
  const got=request();
  assert.deepEqual(Object.keys(got),['id','created','updated','bodySha256','pins']);
  assert.equal(got.created,1798372425);
  assert.equal(got.updated,1798372426);
  assert.deepEqual(got.pins,[pin]);
  assert.deepEqual(samePublication(raw({metadata:'other'}),got),got);
  assert.throws(()=>samePublication(raw({body:fake.body+' '}),got),/publication changed/);
  assert.throws(()=>samePublication(raw({updated_at:'2026-12-27T11:53:47Z'}),got),/publication changed/);
});

test('wrong project, thread, author, missing body, duplicates or ambiguous clock fail',()=>{
  for(const x of [
    {id:first+1},{user:{...fake.user,id:10}},{user:{...fake.user,login:'another'}},
    {url:fake.url+'?x=2'},{html_url:fake.html_url.replace('115#','116#')},
    {issue_url:fake.issue_url.replace('/issues/115','/issues/11')},{minimized:true},
    {body:undefined},{body:fake.body+fake.body},{body:' '},{body:'a'.repeat(16384)+fake.body},
    {updated_at:fake.created_at+'Z'},{updated_at:'2026-12-27T11:53:44Z'},
    {updated_at:'2026-12-27T11:53:45+00:00'},{created_at:'2026-02-30T11:53:46Z'}
  ])assert.throws(()=>request(x));
  for(const bytes of [
    Buffer.from('{"id":1,'+raw().toString().slice(1)),
    Buffer.from(raw().toString().slice(0,-1)+',"updat\\u0065d_at":"2026-12-27T11:53:46Z"}'),
    Buffer.alloc(65537,32),Buffer.from([255]),Buffer.from('null')
  ])assert.throws(()=>publication(bytes,first));
});

test('verify the two public notices and the later edit against the six earlier files',()=>{
  const result=compare();
  assert.equal(result.allowanceSeconds,15);
  assert.deepEqual(result.rows.slice(0,3).map(r=>[r.files,r.edited,r.afterCapture,r.beforeExpiry,r.beforeChange]),
    [[1,false,25,912,264],[3,false,123,765,null],[2,true,18,735,null]]);
  assert.equal(result.additionalIndependentConfirmations,0);
  for(const f of ['offlineProofOfOrigin','independentTimeProved','independentCustody','initialTrustEstablished','releaseEnabled'])
    assert.equal(result[f],false);
});

test('the original invitation preceded the observation and cannot timestamp the update',()=>{
  const mark=stamps()[2],record=entries()[2];
  assert.equal(mark.updated-mark.created,142);
  assert(mark.created<record.ended);
  assert.throws(()=>measure(mark,{...record,posted:mark.created}),/reported update time/);
  assert.throws(()=>measure({...mark,updated:mark.created},{...record,posted:mark.created}),/overlaps/);
});

test('capture clock, expiry and committee boundary use strict margins',()=>{
  const notes=stamps(),r=entries();
  function moved(i,at){
    const body={...notes[i],created:at,updated:at};
    return measure(body,{...r[i],posted:at});
  }
  assert.throws(()=>moved(0,r[0].ended+30),/overlaps/);
  assert.equal(moved(0,r[0].ended+31).afterCapture,1);
  const edge=1655733600+12*11886592-15;
  assert.throws(()=>moved(0,edge),/period change/);
  assert.equal(moved(0,edge-1).beforeChange,1);
  assert.throws(()=>moved(1,edge+1800),/too late/);
  assert.equal(moved(1,edge+1799).beforeExpiry,1);
  assert.throws(()=>measure(notes[0],{...r[0],periodChange:11886593}),/wrong committee/);
});

test('reject a changed file, exchanged return downloads, missing records and reused notices',()=>{
  const notes=stamps(),r=entries();
  const rewrite=(i,files)=>measure(notes[i],{...r[i],files});
  assert.throws(()=>rewrite(0,[r[0].files[0].subarray(0,-1)]),/different retained bytes/);
  const [a,b,c]=r[1].files;
  assert.throws(()=>rewrite(1,[a,c,b]),/different retained bytes/);
  assert.throws(()=>rewrite(1,[a,b]),/different retained bytes/);
  assert.throws(()=>chronology(notes.slice(1),r));
  assert.throws(()=>chronology([...notes,notes[0]],[...r,r[0]]),/reused/);
  assert.throws(()=>chronology(notes.reverse(),r.reverse()),/publication order/);
});

test('the 28 December record needs both announcements and the exact two responses in order',()=>{
  const records=entries(),marks=stamps();
  const {rows}=compare();
  assert.equal(rows.length,5);
  assert.equal(rows[3].files,1);
  assert.equal(rows[4].files,3);
  assert(rows[3].beforeChange>0&&rows[4].beforeChange===null);
  assert.equal(records[3].periodChange,11894784);
  assert.equal(records[4].slot,11894784);
  const [p,q,r]=records[4].files;
  assert.throws(()=>chronology(marks.slice(0,4),records));
  assert.throws(()=>chronology(marks,records.slice(0,4)));
  assert.throws(()=>measure(marks[4],{...records[4],files:[p,r,q]}),/different retained bytes/);
  assert.throws(()=>measure(marks[4],{...records[4],files:[p,q,records[1].files[2]]}),/different retained bytes/);
  assert.throws(()=>measure(marks[3],{...records[3],posted:marks[4].updated}),/reported update time/);
  assert.throws(()=>chronology(marks.with(3,marks[0]),records));
});
