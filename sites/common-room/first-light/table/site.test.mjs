import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {source,worker,client,page} from './integrate.mjs';

const text=(...p)=>readFileSync(join(...p),'utf8');
const hash=v=>createHash('sha256').update(v).digest('hex');
const from=process.env.CAW_FIRST_LIGHT,pair=process.env.CAW_TABLE_PAIR;
const labels=JSON.parse(source('lang.json'));
const codes=["en","fa","es","ja","ar","zh-Hans","zh-Hant","ko","ru","tr","pt","fr","de","it","hi","ur","bn","id","vi","th","fil","uk","nl","pl","el","he","ro","ms","sw"];
test('all 29 site languages have complete actions, suits, quick chat and disclosure',()=>{
  assert.deepEqual(Object.keys(labels),codes);
  const names=Object.keys(labels.en);
  assert.equal(names.length,89);
  for(const l of Object.values(labels)){
    assert.deepEqual(Object.keys(l),names);
    for(const value of Object.values(l)){
      assert.equal(typeof value,'string');
      assert.ok(value.length>0&&value.length<=790);
      assert.doesNotMatch(value,/[<>\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/);
    }
    for(const k of ['suits','faces'])assert.equal(new Set(l[k].split('|')).size,4);
  }
});
test('discreet launchers and table stay scoped, no transfer or executable chat text',()=>{
  const html=text(from,'public/index.html'),js=text(from,'public/i-social.js');
  const old='Reading 17.4.13 · First Light · 1cf95d0da1 · 2026-12-30';
  const newHtml=page(html,true,old,'next','2026-12-31');
  assert.equal(newHtml.match(/data-caw-table-launch/g)?.length,1);
  assert.equal(newHtml.match(/\bdata-lantern\b(?!-)/g)?.length,html.match(/\bdata-lantern\b(?!-)/g)?.length);
  assert.throws(()=>page(newHtml,true,old,'next','2026-12-31'));
  const integrated=client(js);
  assert.ok(integrated.includes('cardRoom.link()'));
  assert.throws(()=>client(integrated));
  for(const name of ['client.mjs','server.mjs','rules.mjs']){
    const s=source(name);
    assert.doesNotMatch(s,/innerHTML|insertAdjacentHTML|eval\(|new Function|postMessage|WebSocket|navigator\.sendBeacon|localStorage|sessionStorage|indexedDB|\bfetch\(|document\.cookie|window\.ethereum|eth_send|sendTransaction|https?:/);
  }
  assert.match(source('client.mjs'),/document.addEventListener\('caw:forget'/);
  assert.match(source('client.mjs'),/el\('bdi','text',text\)/);
  assert.match(source('server.mjs'),/rules\.view\(instance,seat\)/);
  assert.doesNotMatch(source('0002_lantern_tables.sql'),/\b(ALTER|DELETE|INSERT|UPDATE|DROP|TRIGGER|REPLACE)\b/i);
  assert.match(source('rules.mjs'),/crypto\.getRandomValues/);
});
if(pair)test('paired distribution matches the exact integration, preserves existing migration bytes and packed art',()=>{
  const build=JSON.parse(text(pair,'build.json'));
  const before=JSON.parse(text(from,'..','build.json'));
  assert.equal(build.before,before.after);
  assert.equal(build.revision.slice(0,10),build.after.split(' · ')[2]);
  const extension=client(text(from,'public/i-social.js'));
  for(const z of ['tech','codes']){
    const site=join(pair,'cawmmunity.'+z),x=build.builds[z],prior=before.builds[z];
    const changed=Object.keys(x.files).filter(k=>x.files[k]!==prior.files[k]);
    assert.deepEqual(changed.sort(),['index.html',z==='codes'?'tech.html':'codes.html','i-social.js','reading.css'].sort());
    assert.deepEqual(readdirSync(join(site,'public')).sort(),Object.keys(prior.files).sort());
    assert.equal(text(site,'public/i-social.js'),extension);
    assert.equal(text(site,'public/reading.css'),text(from,'public/reading.css')+'\n'+source('table.css'));
    assert.ok(x.size<33554432);
    assert.equal(hash(readFileSync(join(site,'dist/server/index.js'))),x.worker);
    assert.equal(Object.keys(x.files).filter(k=>k.endsWith('.webp')).length,837);
    if(z==='tech'){
      assert.equal(text(site,'flock-api.mjs'),worker(text(from,'flock-api.mjs')));
      const expected=[...readdirSync(join(from,'drizzle')),'0002_lantern_tables.sql'].sort();
      for(const folder of ['drizzle','dist/drizzle']){
        assert.deepEqual(readdirSync(join(site,folder)).sort(),expected);
        for(const file of expected)assert.equal(text(site,folder,file),file.startsWith('0002_')?
          source(file):text(from,'drizzle',file));
      }
    }
  }
});
