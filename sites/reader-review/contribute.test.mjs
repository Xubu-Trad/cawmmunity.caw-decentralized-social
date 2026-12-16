import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseAmount} from '../reading/amounts.mjs';
import {draftBook} from './draft-book.mjs';
import {packet,buildPage,inspect} from './contribute.mjs';
import {hash,catalogs} from '../reading/catalog.mjs';

const pack=packet();
const b=draftBook(pack);
const lang=pack.languages[0].id;
const item=['home.status','Sepolia · بانتظار المراجعة'];
const raw=b.encode(lang,[item]);

test('the effective source and the planned language list have a single origin',()=>{
  const {base,register}=catalogs();
  assert.equal(pack.sourceSha256,hash(base.en));
  assert.equal(b.keys.length,960);
  assert.deepEqual(pack.languages.map(x=>x.id),register.filter(x=>!x.count).map(x=>x.id));
  for(const {id} of pack.languages){
    const empty=inspect(pack,b.encode(id,[]));
    assert.equal(empty.proposed,0);
    assert.deepEqual(empty.missing,b.keys);
    assert.equal(empty.publication,'HOLD');
    assert.equal(empty.browserTests,'NOT_RUN');
  }
  for(const id of Object.keys(base))assert.throws(()=>b.encode(id,[item]));
});

test('partial work, identical duplicates across files and conflicting suggestions',()=>{
  const one=new Map([item]);
  assert.deepEqual(b.combine(lang,one,raw),one);
  const lead=['home.lead','دليل المجتمع'];
  const merged=b.combine(lang,one,b.encode(lang,[lead]));
  assert.equal(merged.size,2);
  assert.equal(inspect(pack,b.encode(lang,[...merged])).missing.length,b.keys.length-2);
  assert.throws(()=>b.combine(lang,one,b.encode(lang,[lead,['home.status','Sepolia · آخر']])),/Conflicting/);
  assert.deepEqual([...one],[item]);
  assert.throws(()=>b.combine(pack.languages[1].id,one,raw),/language/);
});

test('a stale or ambiguous file and false approval fields cannot be imported',()=>{
  for(const edited of [
    raw.replace(pack.sourceSha256,'0'.repeat(64)),raw.replace(pack.candidate,'0'.repeat(64)),
    raw.replace('"HOLD"','"APPROVED"'), raw.replace('{','{"entries":[],'),
    raw.replace('{','{"publish":true,'),raw+' ',raw.slice(1)
  ])assert.throws(()=>b.decode(edited));
  assert.throws(()=>b.encode(lang,[item,item]));
  assert.throws(()=>b.check('constructor','test'));
  assert.throws(()=>b.check('home.status','other network'));
  for(const v of ['<em>','{extra}','\u202e','\ufeff','a\nb','a\u0000','\ud800','z'.repeat(1601)]){
    assert.throws(()=>b.check('home.lead',v));
  }
});

test('input preserves repeated variables and decimal groups across scripts',()=>{
  const {check}=draftBook({...pack,source:{unit:'{user} · 1,234.50 CAW · {user}'}});
  for(const good of ['١٬٢٣٤٫٥٠','۱٬۲۳۴٫۵۰','१,२३४.५०','１,２３４.５０','๑,๒๓๔.๕๐']){
    assert.doesNotThrow(()=>check('unit','{user} '+good+' CAW {user}'));
  }
  for(const bad of ['{user} 1,234.50 CAW','{user} 12.34.50 {user}','{user} ١٬٢٣٤٫٥١ {user}']){
    assert.throws(()=>check('unit',bad));
  }
});

test('a copied English file stays visibly unchanged and unapproved',()=>{
  const all=b.encode(lang,Object.entries(pack.source));
  const report=inspect(pack,all);
  assert.equal(report.missing.length,0);
  assert.deepEqual(report.unchanged,b.keys);
  assert.equal(report.publication,'HOLD');
  assert.equal(report.nativeReview,'PENDING');
});

test('portable workshop is deterministic and has no external connection',()=>{
  const page=buildPage(pack);
  assert.equal(page,buildPage(pack));
  assert.ok(page.includes("connect-src 'none'"));
  assert.ok(!/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|WebSocket)\b/.test(page));
  assert.ok(!/<script[^>]*\bsrc=|<link[^>]*\bhref=|<form/i.test(page));
});

test('both printed review examples leave exactly one smallest unit after all four fees',()=>{
  const guide=readFileSync(new URL('README.md',import.meta.url),'utf8');
  const example=guide.split('\n').find(row=>row.startsWith('| Amounts |'));
  const inputs=example.match(/\p{Nd}+[٫,]\p{Nd}{10,}/gu);
  assert.equal(inputs.length,2);
  const cost=(5000n+2000n+4000n+30000n)*10n**18n;
  for(const [i,lang] of ['es','fa'].entries()){
    assert.equal(parseAmount(inputs[i],lang)-cost,1n);
    assert.throws(()=>parseAmount(inputs[i]+'1',lang));
  }
});
