import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sheet,statement} from './sheet.mjs';
import {render} from './render.mjs';

test('no sharing by default, no role or timing inputs',()=>{
  const book = sheet();
  assert.deepEqual(book.view(),{mode:'',marks:'00000000',draft:'',permission:false,risk:false,words:''});
  book.read();
  book.confirm('risk',true);
  assert.equal(book.confirm('permission',true).words,'');
  assert.equal(book.choose('shared').words,'');
  assert.equal(book.read().words,'');
  assert.match(book.view().draft,/evidence is missing/);
  assert.equal(book.confirm('permission',true).words,'');
  const ready = book.confirm('risk',true);
  assert.equal(ready.words,ready.draft);
  assert.equal(book.confirm('permission',false).words,'');
  assert.equal(book.view().risk,false);
});
test('an unresolved objection cannot be outvoted or overwritten',()=>{
  const book=sheet();
  book.choose('ordinary');
  for(let n=0;n<8;n++)book.mark(n,'s');
  book.mark(6,'d');book.mark(6,'s');book.mark(6,'0');
  assert.equal(book.view().marks,'ssssssds');
  const wording=book.read().draft;
  assert.match(wording,/unresolved disagreement/);
  assert.doesNotMatch(wording,/reported agreement/);
  book.mark(2,'g');
  const next=book.read().draft;
  assert.match(next,/unresolved disagreement/);
  assert.match(next,/custody before the interruption/);
  assert.match(next,/evidence is missing/);
  assert.doesNotMatch(next,/reported agreement/);
});
test('permission is always tied to the reviewed draft',()=>{
  for(const change of [
    b=>b.mark(1,'g'),b=>b.mark(7,'0'),b=>b.mark(0,'s'),b=>b.choose('ordinary'),
    b=>b.choose('shared'),b=>b.read(),b=>b.revoke(),b=>b.clear(),
    b=>b.confirm('permission',false), b=>b.confirm('risk',false)
  ]){
    const b=sheet();b.choose('ordinary');b.mark(0,'s');b.read();
    b.confirm('permission',true);b.confirm('risk',true);
    assert.ok(b.view().words);
    change(b);
    assert.equal(b.view().words,'');
    assert.equal(b.view().permission,false);
    assert.equal(b.view().risk,false);
  }
});
test('invalid values never become text',()=>{
  for(const value of [null,0,{},[],'unexpected handle','file:///data','https://example.invalid','a'.repeat(64),'1234','ssssssss\n',true,'<script>']){
    assert.equal(statement(value,'ssssssss'),'');
    assert.equal(statement('ordinary',value),'');
    const b=sheet();b.choose('shared');b.mark(0,value);
    assert.equal(b.read().draft,'');
    b.choose('ordinary');b.read();b.confirm('permission',true);
    assert.equal(b.confirm(value,true).words,'');
    assert.equal(b.confirm('risk',value).words,'');
  }
  for (const i of [-1,1.5,null,{},'2',8,Infinity,NaN]){
    const b=sheet();b.choose('ordinary');b.mark(i,'g');
    assert.equal(b.read().draft,'');
  }
});
test('all combinations across both scopes collapse to a bounded set of public phrases',()=>{
  let total=0;
  for(const mode of ['ordinary','shared']){
    const distinct=new Set();
    for(let i=0;i<65536;i++){
      const marks=Array.from({length:8},(_,j)=>'0sgd'[(i>>(j*2))&3]).join('');
      const words=statement(mode,marks);
      assert.equal(words.includes('reported agreement'),marks==='ssssssss');
      assert.equal(words.includes('unresolved disagreement'),marks.includes('d'));
      assert.equal(words.includes('evidence is missing'),/[0g]/.test(marks));
      assert.equal(words.includes('one source'),mode==='shared');
      assert.ok(words.endsWith('cannot prove separate custody or an outage and gives no release approval.'));
      assert.ok(words.length<421);
      assert.doesNotMatch(words,/[0-9/@:%?=<>\\_#]|operator [A-Z]|holder [A-Z]/);
      distinct.add(words);total++;
    }
    assert.equal(distinct.size,24);
  }
  assert.equal(total,131072);
});
test('the one-file version is reproducible including both content restrictions',()=>{
  const html=readFileSync(new URL('review.html',import.meta.url),'utf8').replaceAll('\r\n','\n');
  assert.equal(html,render());
  for (const name of ['style','script']){
    const sections=[...html.matchAll(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>','g'))];
    assert.equal(sections.length,1);
    const digest=createHash('sha256').update(sections[0][1]).digest('base64');
    assert(html.includes(name+"-src 'sha256-"+digest+"'"));
  }
  for(const key of ['default-src','base-uri','connect-src','form-action','frame-src','object-src']){
    assert.ok(html.includes(key+" 'none'"));
  }
  assert.doesNotMatch(html,/<(?:a|input|form|textarea|select|iframe|img|video|audio|object|link)\b|\s(?:href|src|on\w+)=|\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|innerHTML|eval|localStorage|sessionStorage|indexedDB|cookie|clipboard|postMessage|serviceWorker|navigator|Date|performance|randomUUID)\b|@import\b|url\(|https?:/i);
});
