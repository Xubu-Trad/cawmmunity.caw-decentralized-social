// node --test sites/common-room/first-light/languages.test.mjs
// No network, storage or account. Supply a built pair for extra byte checks.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext,Script} from 'node:vm';
import {retainOpenTabs} from './paired-catalogs.mjs';
import {lightReader,firstChoice} from './languages.mjs';
import {withNotice} from './notice.mjs';
import {edition,boardGuide} from './pages.mjs';
import {updateSocial} from './social.mjs';
import {updateJournal} from './journal.mjs';

const here=import.meta.dirname;
const read=path=>readFileSync(join(here,path),'utf8');
const json=path=>JSON.parse(read(path));
const source=file=>read('../inputs/reading-163/shared/public/'+file+'.txt');
const catalogs=json('./labels.json');
const guides=json('./boards.json');
const loader=read('./choice.js');
const labels=['automatic','fallback','device','ready','unsupported','preparing'];
const names=json('../../reading/languages.json').map(([id])=>id);
const strings=Object.fromEntries([...names].sort().map(id=>[id,json('../languages/'+id+'.json')]));
const topics=JSON.parse(/const boards=(.+);/.exec(read('../build.mjs'))[1]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const pins=json('../lanterns/results/build.json').builds;
function once(source,before,after) {
  assert.equal(source.split(before).length,2,before.slice(0,64));
  return source.replace(before,()=>after);
}
// Recreate the original catalog from public inputs. This checks the actual
// reader source used in the paired build without needing the entire art tree.
function initial() {
  let extra=read('../catalog.js')
    .replace('/* LANGUAGES */',()=>JSON.stringify(strings))
    .replace('/* TOPICS */',()=>JSON.stringify(topics))
    .replace('/* LEXICON */',()=>JSON.stringify(json('../lexicon.json')));
  extra=once(extra,'      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases]);',[
    '      const added='+JSON.stringify(json('../reading/languages.json'))+'[lang];',
    '      for (const [i,label] of '+JSON.stringify(labels)+'.entries())all["r."+label]=added[i];',
    '      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases,...'+JSON.stringify(json('../reading/phrases.json'))+'[lang]]);'
  ].join('\n'));
  const spot='  window.cawLanguage = startLanguage(messages);';
  const raw=once(source('i18n.js'),spot,extra+spot);
  assert.equal(sha(raw),pins.tech.files['i18n.js']);
  return raw;
}
// Include the same notice keys that are present before the production split.
const input=withNotice('tech','i18n.js',Buffer.from(initial()),pins.tech.files['i18n.js']).toString();
const made=lightReader(input,catalogs,guides,loader);
const en=JSON.parse(made.runtime.match(/^const messages = (.*);$/m)[1]).en;
const bytes=s=>Buffer.byteLength(s);
const files=Object.values(made.index).filter(Boolean);
function readWords(k){
  if(k==='en')return en;
  const [,values,words]=JSON.parse(made.assets[made.index[k].file]);
  const keys=Object.keys(en).filter(k=>k!=='door.confirm'&&k!=='door.earlier'&&k!=='folio.reshared'&&k!=='folio.saved'&&!k.startsWith('visit.')&&!k.startsWith('gate.review'));
  assert.equal(keys.length,values.length);
  const dict=Object.fromEntries(keys.map((key,i)=>[key,values[i]]));
  [dict['door.confirm'],dict['door.earlier']]=words[4];
  assert.equal(dict['door.news'],catalogs[k][11]);
  dict['door.news']=words[0];
  dict['folio.reshared']=words[1];
  dict['folio.saved']=words[2];
  assert.equal(dict['door.picker'],catalogs[k][3]);
  dict['door.picker']=words[3];
  Object.assign(dict,words[5]);
  if(k==='ja')dict['seal.plain']='簡易表示';
  return dict;
}
test('same 29 choices, all original labels and descriptions, all board filters still searchable',()=>{
  const original=JSON.parse(input.match(/^const messages = (.*);$/m)[1]).en;
  const baseline=Object.keys(original);
  new Script(made.runtime);
  new Script(firstChoice(read('../room.js')));
  assert.deepEqual(Object.keys(made.index),names);
  assert.equal(files.length,28);
  assert.equal(Object.keys(made.prior).length,28);
  for(const [file,body] of Object.entries(made.prior)){
    const [id,values]=JSON.parse(body);
    assert.equal(file,'words-'+id.toLowerCase()+'-'+sha(body).slice(0,16)+'.json');
    assert.deepEqual(JSON.parse(made.assets[made.index[id].file])[1],values);
    assert.equal(made.runtime.includes(json('./edition8.json')[id][0]),false);
  }
  assert.equal(new Set(files.map(x=>x.file)).size,28);
  assert(bytes(made.runtime)<bytes(input)*.12);
  for(const id of names) {
    const dict=readWords(id);
    const update=json('./place-note.json')[id];
    assert.equal(dict['door.news'],update);
    assert.equal(dict['folio.reshared'],json('./reshared.json')[id]);
    assert.equal(dict['folio.reshared'].split('{name}').length,2);
    const visit=Object.entries(dict).filter(([k])=>k.startsWith('visit.')&&k!=='visit.stats').map(([,v])=>v);
    const edition=json('./edition8.json')[id];
    // English is inline. readWords for other languages decodes the original
    // file. journey.mjs also checks the visible text after the loader runs.
    const palette=json('./palette-note.json')[id];
    if(id==='en') edition[2]+=' '+palette;
    else {
      assert(made.runtime.includes(JSON.stringify(palette)),id);
      assert(!made.assets[made.index[id].file].includes(palette),id);
    }
    assert.deepEqual(visit,[...json('./visit.json')[id],...json('./journal-labels.json')[id],...edition.slice(2)]);
    assert.equal(dict['gate.recovery27'],edition[0]);
    assert.equal(dict['gate.exercise27'],edition[1]);
    assert.equal(dict['visit.stats'],id==='en'?'Followers {followers} · Following {following}':dict['profile.summary'].replace(/(?: · |・)[^·・]*$/u,''));
    assert.match(dict['visit.stats'],/\{followers\}.*\{following\}/u);
    assert.equal(dict['folio.saved'],json('./saved-excerpt.json')[id]);
    assert.deepEqual([dict['door.confirm'],dict['door.earlier']],json('./place-hints.json')[id]);
    assert(update.includes('reCAW')&&!/[<>{}]/.test(update));
    assert(baseline.every(k=>Object.hasOwn(dict,k)),id);
    assert.equal(new Set(guides[id]).size,29);
    if(id!=='en'){
      const spec=made.index[id],buf=Buffer.from(made.assets[spec.file]);
      assert.equal(JSON.parse(buf.toString())[0],id);
      assert.equal(spec.size,buf.length);
      assert.equal('sha256-'+createHash('sha256').update(buf).digest('base64'),spec.integrity);
      assert(bytes(made.runtime)+buf.length<bytes(input)*.16);
      assert(!made.runtime.includes(guides[id][0]));
    }
    for (const [n,key] of topics.entries()) {
      assert.equal(dict['board.'+key],strings[id].topics[n]);
      assert.equal(dict['door.topic.'+key],guides[id][n]);
      assert(made.boardTerms['board.'+key].includes(strings[id].topics[n]));
    }
    assert.equal(dict['door.picker'],json('./picker-help.json')[id]);
    assert(dict['door.picker'].includes('chatgpt_account_missing') && dict['door.picker'].includes('×'));
  }
});
test('incomplete or unsafe translation inputs are rejected during the build',()=>{
  const missing=structuredClone(guides);
  missing.ja.pop();
  assert.throws(()=>lightReader(input,catalogs,missing,loader));
  const bad=structuredClone(catalogs);
  bad.fa[0]='<i>markup</i>';
  assert.throws(()=>lightReader(input,bad,guides,loader));
});

function harness() {
  const calls=[],updates=[],hints=[],stores=[];
  const document={
    body:{append:n=>hints.push(n)},
    querySelector:()=>null,
    createElement:()=>({setAttribute(){},remove(){this.hidden=true},append(...parts){this.parts=parts}})
  };
  const context={document,languageNames:names.map(id=>[id,id]),catalogs:{en},catalogIndex:made.index,
    AbortController,TextDecoder,btoa,crypto:webcrypto,requestAnimationFrame:fn=>queueMicrotask(fn),message:key=>key,setTimeout:()=>1,clearTimeout(){},
    fetch(url,opts) {
      return new Promise((accept,reject)=>{
        const spec=files.find(f=>'./'+f.file===url);
        const finish=(why='ok')=>{
          if(why==='network')return reject(Error('offline'));
          const file=made.assets[spec.file];
          let payload=Buffer.from(file);
          if(why==='short')payload=payload.subarray(1);
          if(why==='bad')payload.fill(32);
          if(why==='changed'){
            const edited=file.replace('CAW','CAB');
            assert.notEqual(file,edited);
            assert.equal(bytes(edited),spec.size);
            assert.equal(JSON.parse(edited)[0],'ja');
            payload=Buffer.from(edited);
          }
          if(why==='wrong')payload=Buffer.from(file.replace('"ja",','"de",'));
          if(why==='shape')payload=Buffer.from('[]'.padEnd(spec.size,' '));
          accept({ok:why!=='missing',headers:new Headers({'Content-Type':why==='mime'?'text/html':'application/json; charset=utf-8'}),
            arrayBuffer:async()=>payload});
        };
        calls.push({opts,spec,finish});
      });
    },
    applyLanguage(next,remember){updates.push(next);if(remember)stores.push(next);context.language=next},
    language:'en'
  };
  // This transport deliberately ignores fetch integrity. The second digest check must still hold.
  const ui=runInNewContext(loader+'\n;({switchTo,cancelChoice})',context);
  return {calls,updates,hints,stores,ui,context};
}
test('fetch only a valid selection without sending credentials, URLs or drafts',async()=>{
  const {calls,ui,context}=harness();
  for(const value of ['__proto__','constructor','../draft','en?t','/api/flock','en#','x','ja ',null,0,{}])
    assert.equal(await ui.switchTo(value,true),false);
  assert(await ui.switchTo('en'));
  assert.equal(calls.length,0);
  for (const name of names.slice(1)) {
    const p=ui.switchTo(name,true);
    const {opts,spec,finish}=calls.at(-1);
    assert.equal(spec,made.index[name]);
    assert.equal(opts.mode,'same-origin');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.integrity,spec.integrity);
    finish();
    assert(await p);
    assert.equal(context.language,name);
    assert.equal(Object.keys(context.catalogs).length,2);
    assert.deepEqual(JSON.parse(JSON.stringify(context.catalogs[name])),readWords(name));
    assert(await ui.switchTo(name,true));
  }
  assert.equal(calls.length,28);
});
test('a late response cannot override the last choice, a dismissal or English',async()=>{
  const {calls,ui,stores,updates}=harness();
  const first=ui.switchTo('fa',true), next=ui.switchTo('ja',true);
  assert(calls[0].opts.signal.aborted);
  calls[1].finish();
  assert(await next);
  calls[0].finish();
  assert.equal(await first,false);
  const cancel=ui.switchTo('de',true);
  ui.cancelChoice();
  calls[2].finish();
  assert.equal(await cancel,false);
  const dropped=ui.switchTo('ar',true);
  assert(await ui.switchTo('en',true));
  calls[3].finish();
  assert.equal(await dropped,false);
  assert.deepEqual(stores,['ja','en']);
  assert.deepEqual(updates,stores);
});
test('the visible page applies a returned language on a fresh frame and honours cancellation in between',async()=>{
  const {calls,ui,stores,updates,context}=harness();
  let ready;
  const queued=new Promise(done=>{ready=done});
  context.requestAnimationFrame=resume=>ready(resume);
  const first=ui.switchTo('fa',true);
  calls.at(-1).finish();
  const draw=await queued;
  assert.deepEqual(updates,[]);
  assert.deepEqual(stores,[]);
  ui.cancelChoice();
  draw();
  assert.equal(await first,false);
  assert.deepEqual(stores,[]);
  context.document.hidden=true;
  context.requestAnimationFrame=()=>assert.fail('Hidden tabs do not always paint');
  const later=ui.switchTo('fa',true);
  calls.at(-1).finish();
  assert(await later);
  assert.deepEqual(stores,['fa']);
});
test('a first-visit confirmation between download and paint reuses the verified bytes',async()=>{
  const {calls,ui,stores,updates,context}=harness();
  const frames=[];
  let ready;
  const queued=new Promise(done=>{ready=done});
  context.requestAnimationFrame=resume=>{frames.push(resume);ready()};
  const preview=ui.switchTo('fa');
  calls[0].finish();
  await queued;
  const confirm=ui.switchTo('fa',true);
  assert.equal(calls.length,1,'the confirmed preview was fetched twice');
  await new Promise(resolve=>setImmediate(resolve));
  for(const draw of frames.splice(0))draw();
  assert.equal(await preview,false);
  assert(await confirm);
  assert.deepEqual(updates,['fa']);
  assert.deepEqual(stores,['fa']);
  assert.equal(context.language,'fa');
  assert.equal(calls.length,1);
});
test('one load for preview plus confirmation. Retry after missing, changed, invalid or incomplete language',async()=>{
  const {calls,ui,stores,hints}=harness();
  for(const variant of ['network','missing','mime','short','wrong','shape','bad','changed']){
    const load=ui.switchTo('ja',true);
    calls.at(-1).finish(variant);
    assert.equal(await load,false);
    assert.equal(hints.at(-1).parts.at(-1),'door.failed');
    assert.equal(stores.length,0);
  }
  const n=calls.length,preview=ui.switchTo('ja'),accept=ui.switchTo('ja',true);
  assert.equal(calls.length,n+1);
  calls.at(-1).finish();
  assert.equal(await preview,false);
  assert(await accept);
  assert.deepEqual(stores,['ja']);
});
test('apply the real Journal patch without altering sign-in or profile context',()=>{
  const sets=json('../changes.json');
  const apply=(file,code)=>sets[file].reduce((s,[a,b])=>once(s,a,b),code);
  const old=apply('flock-api.mjs',read('../inputs/reading-163/tech/flock-api.mjs.txt'));
  const client=apply('i-social.js',source('i-social.js'));
  assert.equal(sha(old),pins.tech.journal);
  assert.equal(sha(client),pins.tech.files['i-social.js']);
  const api=updateJournal(old), page=updateSocial(client);
  new Script(api.replace('export async function flockAPI','async function flockAPI'));
  for (const script of [page,edition(source('edition.js')),boardGuide(apply('i-journal.js',source('i-journal.js')))]) new Script(script);
  const span=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
  assert.equal(span(api,'    // A default read',"    if (action === 'publish')"),span(old,'    // A default read',"    if (action === 'publish')"));
  assert.equal(span(page,'  const intentKey','  function openJournal'),span(client,'  const intentKey','  function openJournal'));
  assert.throws(()=>updateJournal(api));
  assert.throws(()=>updateSocial(page));
});

function contact(){
  const ctx=harness(),button=new EventTarget(),host=new EventTarget(),timers=new Map();
  const after=()=>{};
  let n=0;
  ctx.context.setTimeout=(fn,delay)=>{timers.set(++n,{fn,delay});return n};
  ctx.context.clearTimeout=id=>timers.delete(id);
  const target={id:'first-language',ownerDocument:{defaultView:host},
    querySelector:s=>s==='.coin-primary'?button:{after}};
  ctx.context.document.querySelector=()=>target;
  const send=(type,id=1,buttonIndex=0)=> (['pointerdown','mousedown','touchstart'].includes(type)?button:host)
    .dispatchEvent(Object.assign(new Event(type),{button:buttonIndex,pointerId:id,isPrimary:true,
      touches:type==='touchstart'?[{}]:[]}));
  let drawn;
  const wait=new Promise(resolve=>drawn=resolve);
  ctx.context.requestAnimationFrame=fn=>{fn();queueMicrotask(drawn)};
  const tick=delay=>{
    const row=[...timers.values()].find(x=>x.delay===delay);
    assert(row);row.fn();
  };
  return {...ctx,send,tick,wait,timers};
}
test('a download that finishes during contact stays pending until the native click',async()=>{
  const {calls,ui,updates,stores,send,wait,timers}=contact();
  const first=ui.switchTo('ja');
  send('pointerdown');
  calls[0].finish();
  await wait;
  send('pointerup',2);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(updates,[]);
  send('pointerup');
  const clicked=ui.switchTo('ja',true);
  assert.equal(await first,false);
  assert.equal(await clicked,true);
  assert.deepEqual(updates,['ja']);
  assert.deepEqual(stores,['ja']);
  assert.equal(calls.length,1);
  assert.equal(timers.size,0);
});
test('drag, cancel, lost focus and missing release never save the preview',async()=>{
  for(const name of ['pointerup','pointercancel','blur','lost']){
    const {ui,calls,updates,stores,send,wait,tick,timers}=contact();
    const first=ui.switchTo('fa');
    send('pointerdown');
    calls[0].finish();
    await wait;
    assert.deepEqual(updates,[]);
    if(name==='lost')tick(8000);
    else send(name);
    if(name==='pointerup')tick(360);
    assert.equal(await first,true);
    assert.deepEqual(updates,['fa']);
    assert.deepEqual(stores,[]);
    assert.equal(timers.size,0);
  }
});
test('dismissal and replacement release a held preview without losing the new choice',async()=>{
  for(const next of [null,'en','es']){
    const {ui,calls,updates,stores,send,wait,timers}=contact();
    const first=ui.switchTo('ja');
    send('pointerdown');
    calls[0].finish();
    await wait;
    if(!next)ui.cancelChoice();
    else {
      const replacement=ui.switchTo(next,true);
      if(next!=='en')calls[1].finish();
      assert.equal(await replacement,true);
    }
    assert.equal(await first,false);
    assert.deepEqual(updates,next?[next]:[]);
    assert.deepEqual(stores,updates);
    assert.equal(timers.size,0);
  }
});

test('mouse-only and touch-only paths keep the translation out of an active press',async()=>{
  for(const [down,up] of [['mousedown','mouseup'],['touchstart','touchend'],['touchstart','touchcancel']]){
    const {ui,calls,updates,stores,send,wait,tick,timers}=contact();
    const preview=ui.switchTo('ja');
    send(down);
    calls[0].finish();
    await wait;
    assert.deepEqual(updates,[]);
    send(up);
    if(up!=='touchcancel')tick(360);
    assert.equal(await preview,true);
    assert.deepEqual(updates,['ja']);
    assert.deepEqual(stores,[]);
    assert.equal(timers.size,0);
  }
});
test('compatibility mouse events cannot finish the pointer wait or create a second one',async()=>{
  const {ui,calls,updates,stores,send,wait,timers}=contact();
  const preview=ui.switchTo('es');
  send('pointerdown',42);
  send('mousedown');
  send('mouseup');
  calls[0].finish();
  await wait;
  assert.deepEqual([...timers.values()].map(t=>t.delay),[8000]);
  assert.deepEqual(updates,[]);
  send('pointerup',42);
  assert.deepEqual([...timers.values()].map(t=>t.delay),[360]);
  const clicked=ui.switchTo('es',true);
  assert.equal(await preview,false);
  assert.equal(await clicked,true);
  assert.deepEqual(stores,['es']);
  assert.equal(timers.size,0);
});
test('a secondary mouse button does not hold the preview',async()=>{
  const {ui,calls,updates,stores,send,timers}=contact();
  const preview=ui.switchTo('ja');
  send('mousedown',1,2);
  calls[0].finish();
  assert.equal(await preview,true);
  assert.deepEqual(updates,['ja']);
  assert.deepEqual(stores,[]);
  assert.equal(timers.size,0);
});

test('Open Journal tabs keep both previous language generations, including their original bytes',()=>{
  const history=json('./catalogs-1748.json');
  const kept=retainOpenTabs(made,history);
  assert.equal(Object.keys(kept.prior).length,56);
  assert.equal(kept.edits.size,28);
  assert.equal(Object.keys(made.prior).length,28);
  const ids=new Map();
  for(const [file,raw] of Object.entries(kept.prior)){
    const [id,labels,extra]=JSON.parse(raw);
    ids.set(id,(ids.get(id)||0)+1);
    const hash=sha(raw);
    assert.equal(file,'words-'+id.toLowerCase()+'-'+hash.slice(0,16)+'.json');
    const current=made.index[id].file;
    assert.notEqual(file,current);
    const active=JSON.parse(made.assets[current]);
    assert.deepEqual(labels,active[1]);
    if(extra){
      assert.equal(history[id].digest,hash);
      assert.equal(extra[3],history[id].picker);
      assert.equal(extra[5]['visit.edition'],history[id].edition);
      assert.notEqual(extra[3],active[2][3]);
      assert.notEqual(extra[5]['visit.edition'],active[2][5]['visit.edition']);
      extra[3]=active[2][3];
      extra[5]['visit.edition']=active[2][5]['visit.edition'];
      assert.deepEqual(extra,active[2]);
    }else assert.equal(made.prior[file],raw);
  }
  assert.equal(ids.size,28);
  for(const n of ids.values())assert.equal(n,2);
  for(const id of names){
    const help=readWords(id)['door.picker'];
    assert.equal(help.split('chatgpt_account_missing').length,2);
    assert(help.includes('Google')&&help.includes('×'));
    assert(!/https?:|[\u0000-\u001f<>]/.test(help));
  }
  assert.match(readWords('en')['door.picker'],/Use another account.*usual sign-in method.*same account.*Continue with Google/);
  assert.match(readWords('ja')['door.picker'],/別のアカウントを使用.*同じアカウント.*Google で続行.*外さず/);
});

test('The archive of published language files rejects a missing entry, substituted wording or a changed pin',()=>{
  for(const change of [h=>delete h.ja,h=>h.ja.picker=h.es.picker,h=>h.fa.digest='0'.repeat(64),h=>h.fr.edition+='!']){
    const history=json('./catalogs-1748.json');
    change(history);
    assert.throws(()=>retainOpenTabs(made,history));
  }
});

test('Optional cover wording explains the fallback without replacing existing language files',()=>{
  const notice=json('gallery-notice.json');
  const changed=lightReader(input,catalogs,guides,loader,notice);
  assert.deepEqual(changed.index,made.index);
  assert.deepEqual(changed.assets,made.assets);
  assert.deepEqual(changed.prior,made.prior);
  assert.equal(JSON.parse(changed.runtime.match(/^const messages = (.*);$/m)[1]).en['visit.gallery'],notice.en);
  for(const id of names){
    assert(changed.runtime.includes(JSON.stringify(notice[id])),id);
    assert(!made.runtime.includes(JSON.stringify(notice[id])),id);
  }
  const missing={...notice};delete missing.ja;
  for(const bad of [missing,{...notice,other:'test'},{...notice,es:'<b>GitHub Moonlit Vale</b>'},
      {...notice,fr:'GitHub'},{...notice,en:'Moonlit Vale'},{...notice,ar:notice.en.repeat(4)}])
    assert.throws(()=>lightReader(input,catalogs,guides,loader,bad));
});
