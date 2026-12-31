import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {build} from './render.mjs';
const data=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const labels=()=>data('../words.json');
const guides=()=>data('languages.json');
const html=build();
test('the single file is deterministic and restricts styles to its exact hash',()=>{
  assert.equal(build(),html);
  assert(Buffer.byteLength(html)<104857);
  const css=html.match(/<style>([\s\S]+?)<\/style>/)[1];
  const sum=createHash('sha256').update(css).digest('base64');
  const policy=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(policy,"default-src 'none'; style-src 'sha256-"+sum+"'; form-action 'none'; base-uri 'none'");
  assert(!/url\s*\(|@import/i.test(css));
});
test('each language has one target and a return to the language list',()=>{
  const words=labels();
  const sections=[...html.matchAll(/<article tabindex="-1" lang="([^"]+)" dir="(rtl|ltr)" id="([^"]+)"[\s\S]*?<\/article>/g)];
  assert.equal(sections.length,29);
  assert.equal(sections.at(-1)[1],'en');
  for(const [doc,id,dir,anchor] of sections){
    assert.equal(id,anchor);
    assert(words[id]);
    assert.equal((html.match(new RegExp('href="#'+id+'"','g'))||[]).length,1);
    assert(doc.includes('href="#languages"'));
    assert.equal((doc.match(/class="status"/g)||[]).length,id==='en'?0:1);
    assert.equal(dir,['fa','ar','ur','he'].includes(id)?'rtl':'ltr');
    assert(doc.indexOf('class="ask"')<doc.indexOf('<table'));
    assert(doc.indexOf('</table>')<doc.indexOf('<details>'));
    assert.equal((doc.match(/scope="row"/g)||[]).length,2);
  }
});
test('no embeds, remote resources, form or link to any service except the three source passages',()=>{
  assert(!/<(?:iframe|object|script|form|link|img|video|audio|base|embed|input|button)\b|\son\w+\s*=|hold.?em|poker|\/api\/|https:\/\/cawmmunity\./i.test(html));
  const external=[...html.matchAll(/href="([^"#][^"]*)"/g)].map(m=>m[1]);
  assert.equal(external.length,29*3);
  for(const fragment of ['L54-L55','L118','L139']){
    const link='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md?plain=1#'+fragment;
    assert.equal(external.filter(x=>x===link).length,29);
  }
  assert.equal((html.match(/rel="noreferrer noopener"/g)||[]).length,external.length);
});
test('a changed amount stops the whole build',()=>{
  const words=labels();
  words.en.ask=words.en.ask.replace('2,000','12,000');
  assert.throws(()=>build(words));
  words.en.ask=labels().en.ask+' 2,000';
  assert.throws(()=>build(words));
});
test('reject missing guides, invalid ids, direction changes and unexpected controls',()=>{
  const words=labels(),locales=guides();
  delete locales.es;
  assert.throws(()=>build(words,locales));
  locales.es=guides().es;
  locales.ja.dir='rtl';
  assert.throws(()=>build(words,locales));
  locales.ja.dir='ltr';
  locales.unsafe=locales.ja;
  words.unsafe=words.ja;
  delete words.ja;delete locales.ja;
  assert.throws(()=>build(words,locales));
  const bad=guides();
  bad.fa.name+='\u202eXX';
  assert.throws(()=>build(labels(),bad));
});
test('translated copy and accessible names remain text',()=>{
  const words=labels(),locales=guides();
  words.fr.why='<img src=x>';
  locales.tr.name='x" data-extra="y';
  locales.ar.basis='</p><script>test</script>';
  const rendered=build(words,locales);
  assert(!rendered.includes('<img src=x>'));
  assert(!rendered.includes(' data-extra="y'));
  assert(!rendered.includes('<script>'));
  assert(rendered.includes('&lt;img src=x&gt;'));
  assert(rendered.includes('x&quot; data-extra=&quot;y'));
  assert(rendered.includes('&lt;/p&gt;&lt;script&gt;test&lt;/script&gt;'));
});
