// Scope the public question to one freely readable example. All checks use disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
import {source,client,page} from './insert.mjs';

const prev=process.env.CAW_TABLE_PAIR;
const current=process.env.CAW_QUESTIONS;
const file=(...p)=>readFileSync(join(...p));
const text=(...p)=>file(...p).toString();
const sha=b=>createHash('sha256').update(b).digest('hex');
const labels=JSON.parse(source('words.json'));
const html=source('question.html');
test('each site language covers the complete comparison, prompt and copy states',()=>{
  const expected=Object.keys(JSON.parse(source('../table/lang.json'))).sort();
  assert.equal(expected.length,29);assert.deepEqual(Object.keys(labels).sort(),expected);
  const keys=[...html.matchAll(/data-q5="([a-z]+)"/g)].map(m=>m[1]).concat('copied','selected').sort();
  assert.deepEqual(keys,Object.keys(labels.en).sort());
  for(const [lang,row]of Object.entries(labels)){
    assert.deepEqual(Object.keys(row).sort(),keys,lang);
    for(const v of Object.values(row))assert.doesNotMatch(v,/[<>\u0000-\u001f\u007f\u202A-\u202E\u2066-\u2069]/u);
    if(lang!=='en')assert.notEqual(row.privacy,labels.en.privacy);
  }
});
test('column widths respect the whole translated word and keep each amount together',()=>{
  const style=source('question.css');
  assert.match(style,/table-layout:auto/);
  assert.doesNotMatch(style,/table-layout:fixed/);
  assert.match(style,/th\{overflow-wrap:break-word\}/);
  assert.match(style,/td bdi,[^{]+\{white-space:nowrap\}/);
  assert(labels.bn.ask.includes(labels.bn.stakers));
  assert.equal(labels.es.stakers,'Participantes en staking');
});

test('the two readings conserve 2,000 and neither grants a vote or collects a response',()=>{
  const amounts=[...html.matchAll(/<td[^>]*><bdi dir="ltr">([0-9,]+)<\/bdi>/g)].map(m=>Number(m[1].replace(',','')));
  assert.deepEqual(amounts,[2000,0,1600,400]);
  assert.equal(amounts[0]+amounts[1],amounts[2]+amounts[3]);
  assert.match(html,/L55/);assert.match(html,/L139/);
  assert.doesNotMatch(html,/<(?:form|iframe|script|input)|\son\w+=|name=/i);
  assert.match(html,/id="question-05"/);assert.match(html,/decisions.html#q05/);
  assert.match(html,/decisions.html#q01/);assert.match(html,/\/issues\/104"/);
  assert.equal((html.match(/rel="noopener noreferrer"/g)||[]).length,3);
});
test('no remote service, URL parameter, application storage, HTML interpretation or ambient clipboard read',()=>{
  const js=client('/* before */');new Script(js);
  assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|postMessage|localStorage|sessionStorage|indexedDB|cookie|clipboard\.read|location\.(?:href|search)|innerHTML|insertAdjacentHTML|document\.write|new Function|eval\(|\.submit\(/);
  assert.match(js,/action\.addEventListener\('click',[\s\S]*navigator\.clipboard\.writeText\(input\.value\)/);
  assert.match(html,/<template><textarea[^>]+autocomplete="off"/);
  assert.match(js,/input\.remove\(\)/);assert.match(js,/'pagehide',clear/);
  assert.throws(()=>client(js));
});
test('the build stops if a publication marker or host is wrong or the question already exists',()=>{
  assert(prev,'set CAW_TABLE_PAIR');
  const old=JSON.parse(text(prev,'build.json'));
  for(const z of ['tech','codes']){
    const src=text(prev,'cawmmunity.'+z,'public','index.html');
    const go=s=>page(s,z==='tech',old.after,'next','2026-12-31');
    assert.throws(()=>go(src+old.after));
    assert.throws(()=>go(src.replace('data-lantern-news','removed')));
    assert.throws(()=>go(src+html));
    assert.throws(()=>page(src,z!=='tech',old.after,'next','2026-12-31'));
    assert.equal(go(src).split('id="question-05"').length,2);
  }
});
for(const zone of ['tech','codes'])test('only the agreed public surfaces changed on '+zone,()=>{
  assert(current&&prev,'set both build directories');
  const now=JSON.parse(text(current,'build.json')),last=JSON.parse(text(prev,'build.json'));
  assert.equal(now.before,last.after);assert.equal(last.revision,'ed91c06fcc8ea7e60478434912baf625d6ccee86');
  assert(now.after.startsWith('Reading 17.4.16 · First Light · '+now.revision.slice(0,10)));
  const ap='cawmmunity.'+zone;
  const a=last.builds[zone],b=now.builds[zone];
  assert.deepEqual(Object.keys(a.files).sort(),Object.keys(b.files).sort());
  assert.equal(a.builder,b.builder);assert.equal(a.journal,b.journal);
  const old=join(prev,ap),next=join(current,ap);
  const portals=['index.html',zone==='codes'?'tech.html':'codes.html'];
  const changes=Object.keys(b.files).filter(n=>a.files[n]!==b.files[n]);
  assert.deepEqual(changes.sort(),[...portals,'i-social.js','reading.css'].sort());
  for(const name of portals){
    const body=page(text(old,'public',name),(zone==='tech')===(name==='index.html'),now.before,now.after,now.after.split(' · ').at(-1));
    assert.equal(sha(file(next,'public',name)),sha(body));
    assert.equal(body.split('id="question-05"').length,2);
    assert.match(body,/data-lantern-news/);assert.match(body,/data-msg="gate.recovery27"/);
    if((zone==='tech')===(name==='index.html'))assert.match(body,/data-caw-table-launch/);
  }
  assert.equal(sha(client(text(old,'public','i-social.js'))),b.files['i-social.js']);
  assert.equal(sha(text(old,'public','reading.css')+'\n'+source('question.css')),b.files['reading.css']);
  assert.equal(sha(file(next,'dist/server/index.js')),b.worker);assert(b.size<32*1024*1024);
  assert.equal(Object.keys(b.files).filter(n=>n.endsWith('.webp')).length,837);
  if(zone==='tech'){
    assert.equal(sha(file(next,'flock-api.mjs')),a.journal);
    const list=readdirSync(join(old,'drizzle')).sort();
    assert.equal(list.length,3);
    for(const name of ['drizzle','dist/drizzle']){
      assert.deepEqual(readdirSync(join(next,name)).sort(),list);
      for(const n of list)assert.equal(sha(file(next,name,n)),sha(file(old,'drizzle',n)));
    }
  }
});
