// Scope the public question to one freely readable example. All checks use disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
import {source,client,page,exampleAmounts} from './insert.mjs';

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
  const keys=[...html.matchAll(/data-q5="([a-z]+)"/g)].map(m=>m[1]).concat('copied','selected','practice').sort();
  assert.deepEqual(keys,Object.keys(labels.en).sort());
  for(const [lang,row]of Object.entries(labels)){
    assert.deepEqual(Object.keys(row).sort(),keys,lang);
    for(const v of Object.values(row))assert.doesNotMatch(v,/[<>\u0000-\u001f\u007f\u202A-\u202E\u2066-\u2069]/u);
    if(lang!=='en')for(const key of ['privacy','practice','context'])assert.notEqual(row[key],labels.en[key]);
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
  assert(now.after.startsWith('Reading 17.4.19 · First Light · '+now.revision.slice(0,10)));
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

test('the two answers precede the source links and the optional draft in reading order',()=>{
  const steps=['id="leaf-question"','data-q5="context"','data-q5="ask"',
    '<table','L55','L139','</table>','class="fl-sources"','class="fl-write"'];
  let at=-1;
  for (const text of steps){
    const found=html.indexOf(text);
    assert(found>at,text);
    at=found;
  }
  assert.match(html,/<div class="fee-leaf" id="question-05" tabindex="-1"/);
});
for(const tech of [true,false])test('choose a path before comparing fees on '+(tech?'the Journal':'the guide'),()=>{
  const root=tech?'cawmmunity.tech':'cawmmunity.codes';
  const here=text(current,root,'public','index.html');
  const prior=text(prev,root,'public','index.html');
  const start=tech?'welcome':'quickstart';
  const main=here.split('<main id="main"')[1].split('</main>')[0];
  const intro=main.slice(main.indexOf('class="welcome fl-start"'),main.indexOf('class="availability"'));
  assert(main.indexOf('class="welcome fl-start"')>0);
  assert(intro.includes('id="'+start+'"'));
  assert.equal(intro.split('<h3>').length,4);
  assert(!intro.includes('sign-in?')&&!intro.includes('<form'));
  assert(intro.includes('href="#question-05"'));
  assert.equal(main.split('id="reading-mode"').length,2);
  assert.equal(main.split('id="shortcuts"').length,2);
  assert(main.indexOf('id="shortcuts"')>main.indexOf('class="fl-settings"'));
  assert.equal(here.split('id="question-05"').length,2);
  for(const id of tech?['journal','boards','journal/general','wallet','status','explore','project']:['verify','architecture','words','sources']){
    assert(intro.includes('href="#'+id+'"'),id);
  }
  const end=main.indexOf('id="question-05"');
  assert(end>main.indexOf('class="availability"'));
  assert(main.lastIndexOf('</details>',end)>main.indexOf('class="availability"'));
  for(const id of tech?['project','status']:['architecture','evidence','sources']){
    const i=main.indexOf('id="'+id+'"');assert(i>main.indexOf('class="availability"')&&i<end,id);
  }
  assert.equal(here.match(/<img data-scene-art[^>]*>/)?.[0],prior.match(/<img data-scene-art[^>]*>/)?.[0]);
  assert.match(here,/data-fl-news/);
  assert(here.includes(tech?'href="codes.html" data-cross':'href="tech.html#journal" data-cross'));
  assert.equal(here.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0],
    prior.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0]);
});


function arrival(hash='#question-05'){
  const document=new EventTarget(),window=new EventTarget();
  const heading={getBoundingClientRect:()=>({top:185,bottom:215,height:30})};
  let finish;
  const fonts={status:'loading',ready:new Promise(done=>{finish=done})};
  const frames=[],moves=[];
  const node=id=>Object.assign(new EventTarget(),{id,getClientRects:()=>[1],
    scrollIntoView:()=>moves.push(id),querySelector:()=>heading});
  const start=node('quickstart'),region=node('question-05'),draft=node('editor');
  draft.contains=el=>el===draft;
  const field=node('leaf-reason'),template={
    content:{firstElementChild:{cloneNode:()=>field}},after:()=>{}
  };
  field.remove=()=>{field.removed=true};
  window.scrollBy=o=>moves.push(o.top);
  const elements={template,button:node('copy'),'[role=status]':node('status'),details:draft};
  region.querySelector=s=>elements[s];
  const figures=Array.from({length:5},()=>({textContent:''}));
  region.querySelectorAll=s=>{assert.equal(s,'caption bdi,td bdi');return figures};
  Object.assign(document,{fonts,documentElement:{lang:'es'},
    getElementById:id=>id==='leaf-question'?heading:region,
    querySelector:s=>s==='.fl-start'?start:null,querySelectorAll:()=>[]});
  const location={hash};
  new Script(client('')).runInNewContext({window,document,location,innerHeight:730,
    AbortController,requestAnimationFrame:fn=>frames.push(fn)});
  const enter=()=>document.dispatchEvent(new Event('caw:entered'));
  const flush=()=>{while(frames.length)frames.shift()()};
  const loaded=async()=>{fonts.status='loaded';finish();await fonts.ready;flush()};
  return {moves,enter,flush,loaded,window,document,location,draft,field,figures};
}
test('only a linked first visit follows the chosen language and a late font',async()=>{
  for(const fragment of ['#question-05','#quickstart','','#journal','#boards','#wallet']){
    const a=arrival(fragment);
    a.enter();a.flush();
    const wanted=['#question-05','#quickstart'].includes(fragment)?[fragment.slice(1)]:[];
    assert.deepEqual(a.moves,wanted);
    await a.loaded();assert.deepEqual(a.moves,[...wanted,...wanted]);
    a.enter();a.flush();assert.equal(a.moves.length,wanted.length*2);
  }
});
test('a pending language correction yields to reading, navigation or editing',async()=>{
  for(const kind of ['pointerdown','wheel','touchmove','keydown','hashchange','pagehide','draft','route']){
    for(const late of [false,true]){
      const a=arrival();a.enter();if(late)a.flush();
      if(kind==='draft')a.document.activeElement=a.draft;
      else if(kind==='route')a.location.hash='#journal';
      else a.window.dispatchEvent(new Event(kind));
      a.flush();await a.loaded();
      assert.equal(a.moves.length,Number(late),kind);
    }
  }
});

test('all 29 translations show the same price and both allocations in the reader’s notation',()=>{
  const {document,figures}=arrival();
  const expected={
    '2,000':['0','1,600','400'],'2.000':['0','1.600','400'],'2 000':['0','1 600','400'],
    '۲٬۰۰۰':['۰','۱٬۶۰۰','۴۰۰'],'٢٬٠٠٠':['٠','١٬٦٠٠','٤٠٠'],'২,০০০':['০','১,৬০০','৪০০']
  };
  const seen=new Set();
  for(const lang of [...Object.keys(labels),'unknown','__proto__','en']){
    document.documentElement.lang=lang;
    document.dispatchEvent(new Event('caw:language'));
    const prompt=(Object.hasOwn(labels,lang)?labels[lang]:labels.en).ask;
    const total=Object.keys(expected).find(t=>prompt.includes(t));
    assert(total,lang);seen.add(total);
    assert.deepEqual(figures.map(x=>x.textContent),[total+' tCAW',total,...expected[total]],lang);
  }
  assert.equal(seen.size,6);
});
test('a changed, missing or ambiguous price fails the build',()=>{
  for(const ask of ['1,999','12.000','2.0000','2.000 and 2,000','2,000 or 2,000','']){
    assert.throws(()=>exampleAmounts({es:{ask}}));
    assert.throws(()=>exampleAmounts({ja:{ask:'「いいね」1件 '+ask}}));
  }
});

test('tabbing to the draft reveals all lines once and respects a smaller visual viewport',()=>{
  for(const [y,height,viewport,delta] of [
    [806,130,844,449],[-50,130,844,-407],[98,130,844,0],[355,130,410,200],
    [462,540,410,435],[12,0,410,0]
  ]){
    const a=arrival(),offset=viewport===410?15:0;
    a.window.visualViewport={offsetTop:offset,height:viewport};
    a.draft.open=true;a.draft.dispatchEvent(new Event('toggle'));
    a.field.getBoundingClientRect=()=>({top:y,bottom:y+height,height});
    a.draft.dispatchEvent(Object.assign(new Event('keydown'),{key:'Tab'}));
    a.document.activeElement=a.field;
    a.flush();a.flush();
    assert.deepEqual(a.moves,delta?[delta]:[]);
  }
});

test('scroll, input, closing a draft or moving on cancels an outstanding keyboard adjustment',()=>{
  for(const action of ['wheel','pointerdown','touchmove','keydown','hashchange','pagehide','blur','close','ordinary']){
    const a=arrival();
    a.draft.open=true;a.draft.dispatchEvent(new Event('toggle'));
    a.field.getBoundingClientRect=()=>({top:704,bottom:834,height:130});
    a.draft.dispatchEvent(Object.assign(new Event('keydown'),{key:action==='ordinary'?'x':'Tab'}));
    a.document.activeElement=a.field;
    if(action==='blur')a.document.activeElement=a.draft;
    else if(action==='close')a.draft.open=false;
    else if(action!=='ordinary')a.window.dispatchEvent(new Event(action));
    a.flush();assert.deepEqual(a.moves,[],action);
    if(action==='pagehide')assert.equal(a.field.removed,true);
  }
});
