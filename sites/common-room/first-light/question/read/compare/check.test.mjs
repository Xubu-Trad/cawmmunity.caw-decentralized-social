import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {render,revision} from './render.mjs';

const load=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const html=load('questions.html'),js=load('compare.js');
const data=JSON.parse(load('questions.json'));
const labels=JSON.parse(load('labels.json'));
const sha=text=>createHash('sha256').update(text).digest('base64');

test('the single-file handout is exactly the reviewed build',()=>{
  assert.equal(render(),html);
  assert.equal(data.revision,revision);
  assert.equal(revision,'6cd8a7959b380c0a61f3aa3a4475960eef8b09f7');
  assert.equal((html.match(/<script>/g)||[]).length,1);
  assert.equal((html.match(/<style>/g)||[]).length,1);
  for(const [tag,kind] of [['script','script-src'],['style','style-src']]){
    const body=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert(html.includes(kind+" 'sha256-"+sha(body)+"'"));
  }
  assert(!/unsafe-inline|unsafe-eval|data:text\/html|\bnonce=/.test(html));
});

test('no outbound draft path, identifier, form or HTML interpreter',()=>{
  for(const directive of ['default-src','connect-src','base-uri','form-action','object-src'])
    assert(html.includes(directive+" 'none'"));
  assert.doesNotMatch(js,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|sendBeacon|WebSocket|EventSource|cookie|eval|innerHTML|document\.write|insertAdjacentHTML|outerHTML|window\.open|navigator|postMessage|importScripts)\b/);
  assert.doesNotMatch(html,/<(?:iframe|form|object|embed|link|audio|video)\b/i);
  assert.equal((js.match(/\.href\s*=/g)||[]).length,1);
  assert(js.includes("a.rel='noopener noreferrer'")&&js.includes("a.referrerPolicy='no-referrer'"));
  assert(js.includes("window.addEventListener('pagehide',()=>{drafts.clear();root.replaceChildren()})"));
  assert.deepEqual([...html.matchAll(/https?:\/\/([^/ "'<>]+)/g)].map(x=>x[1]),['github.com']);
});

test('one question per number, two readings and an open alternative in both languages',()=>{
  assert.equal(data.questions.length,14);
  for(const [lang,words] of Object.entries(labels)){
    assert(words.other&&words.status&&words.private&&words.notice&&words.before);
    assert.equal(new Set(data.questions.map(q=>q[lang][0])).size,14);
    for(const [i,q] of data.questions.entries()){
      assert.equal(q.id,String(i+1).padStart(2,'0'));
      assert.equal(q[lang].length,4);
      assert.notEqual(q[lang][2],q[lang][3]);
    }
    const fifth=data.questions[4][lang];
    assert(fifth[1].includes('2,000')&&fifth[2].includes('2,000'));
    assert(fifth[3].includes('1,600')&&fifth[3].includes('400'));
  }
});

test('all excerpts agree with the two pinned plaintext sources at their stated lines',()=>{
  const dir=process.env.CAW_PRIMARY;
  assert(dir,'Set CAW_PRIMARY to sources/primary at '+revision);
  const pins={
    "manifesto-pinned.md": "066b14262bd29118a8f86d75bece0d5bde96c2b665b1a3b356c3867689094761",
    "r2-message.txt": "2a77d034354b3ee698dd0266f93dfd5627e033cb8f79ec891498b80b7eab0e52"
  };
  const lines=name=>{
    const body=readFileSync(join(dir,name),'utf8').replaceAll('\r\n','\n');
    assert.equal(createHash('sha256').update(body).digest('hex'),pins[name],name);
    return body.split('\n');
  };
  const source={manifesto:lines('manifesto-pinned.md'),r2:lines('r2-message.txt')};
  let count=0;
  for(const q of data.questions){
    const seen=new Set();
    for(const [type,line,quote] of q.sources){
      const ref=type+'-'+line;
      assert.equal(quote,source[type][line-1]?.trim(),q.id+' '+ref);
      assert(!seen.has(ref));seen.add(ref);count++;
    }
    assert(seen.size);
  }
  assert.equal(count,49);
});
