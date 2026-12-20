// Reading 17. Shared controls, preferences and local public-text translation.
// No requests, cookies, telemetry, viewer identity or account storage.
(()=>{
'use strict';
const ui=window.cawLanguage,names=window.cawLocales,root=document.documentElement;
if(!ui||!names)return;
const $=s=>document.querySelector(s);
const el=(tag,css='',str='')=>{const n=document.createElement(tag);n.className=css;n.textContent=str;return n};
const t=k=>ui.message(k.includes('.')?k:'r.'+k);
const field=(tag,k,css='')=>ui.bind(el(tag,css),k.includes('.')?k:'r.'+k);
const read=k=>{try{return localStorage.getItem('caw.'+k)}catch{return null}};
const write=(k,v)=>{try{localStorage.setItem('caw.'+k,v)}catch{}};
function optionList(value){
  const sel=el('select');
  for(const [id,name,,dir] of names){
    const opt=new Option(name,id);opt.lang=id;opt.dir=dir;sel.add(opt);
  }
  sel.value=value;return sel;
}
const ask=!names.some(([id])=>id===read('language.v1'))&&!window.cawCarriedLanguage&&
  !new URL(location.href).searchParams.has('journal-entry');
const canSeePublic=!!$('#replay-intro');
// A sender left open during a 17 → 16.3 rollback keeps a working #explore
// fragment. Upgrade that single guide destination locally on a new receiver.
if(canSeePublic && location.hash==='#explore'){
  const url=new URL(location.href);
  if(url.searchParams.get('practice')==='1'){
    url.searchParams.delete('practice');url.hash='wallet';
    history.replaceState(history.state,'',url);
  }
}
let automatic=read('translate.v1')!=='off';
function check(){
  const l=el('label','room-check'),box=el('input');
  box.type='checkbox';box.checked=automatic;
  box.addEventListener('change',()=>{
    automatic=box.checked;
    write('translate.v1',automatic?'on':'off');
    for(const item of document.querySelectorAll('.room-check input'))item.checked=automatic;
    refresh();
  });
  l.append(box,field('span','auto'));
  return l;
}
if(canSeePublic)$('#language-sheet .language-heading')?.after(check(),field('small','support','r-limits'));
if(ask){
  const dialog=el('dialog','room-sheet');
  dialog.id='first-language';dialog.setAttribute('aria-labelledby','prefer-title');
  const h=field('h2','chooseLanguage');h.id='prefer-title';
  const sel=optionList(ui.language);sel.id='preferred';sel.setAttribute('aria-labelledby',h.id);
  const proceed=field('button','useLanguage','coin-primary'),hint=field('p','chooseHint','coin-help');
  const warning=field('span','globe.draft','r-draft');
  const value=()=>{warning.hidden=sel.value==='en'};
  sel.onchange=()=>{ui.switchTo(sel.value);value()};
  value();
  const crest=el('div','lang-crest','C A W');crest.setAttribute('aria-hidden','true');
  dialog.append(crest,h,sel,warning);
  if(canSeePublic)dialog.append(check(),field('small','support','r-limits'));
  dialog.append(proceed,hint);document.body.append(dialog);
  function accept(){
    if(!dialog.open)return;
    ui.switchTo(sel.value,true);
    dialog.close();dialog.remove();
    document.dispatchEvent(new Event('caw:entered'));
  }
  proceed.onclick=accept;
  dialog.oncancel=e=>{e.preventDefault();accept()};
  sel.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();accept()}});
  dialog.showModal();
}
// Keep the original interactive post unchanged. A translation is always isolated
// plain text, never a new rich link or a source for copying, quoting or replying.
const known=new WeakMap(),cache=new Map();
const normalize=x=>x.normalize('NFC').trim().replace(/\s+/gu,' ').replace(/’/g,"'").toLowerCase();
const short=new Map();
for(const [lang,phrases] of Object.entries(window.cawPhrases)){
  phrases.forEach((p,i)=>{
    const key=normalize(p);
    if(!short.has(key))short.set(key,{index:i,langs:new Set()});
    const term=short.get(key);
    // A few languages use the same words for “thanks” and “thank you”,
    // or “hello” and “good morning”. Prefer the general greeting.
    if(term.index===i||term.index===1&&i===10||term.index===0&&i===3)term.langs.add(lang);
    else term.index=-1;
  });
}
// Only translate a whole known utterance or group of complete sentences.
// Never guess about a partially understood claim (especially a negation).
function offline(original,target,from){
  const pieces=original.split(/([。.!！?？؟।۔\n]+)/u);
  const answers=[];
  let sources=null;
  for(let i=0;i<pieces.length;i++){
    if(i%2||!pieces[i].trim()){answers.push(pieces[i]);continue}
    const entry=short.get(normalize(pieces[i].replace(/^[¿¡]/u,'')));
    if(!entry||entry.index<0||from&&!entry.langs.has(from))return null;
    sources=sources?[...sources].filter(l=>entry.langs.has(l)):[...entry.langs];
    if(!sources.length)return null;
    const reply=window.cawPhrases[target][entry.index];
    answers.push(pieces[i].replace(/\S[\s\S]*\S|\S/u,()=>reply));
  }
  if(!sources||sources.includes(target))return original;
  return answers.join('');
}
const base=lang=>String(lang||'').toLowerCase().split('-')[0];
const same=(a,b)=>a===b||(base(a)===base(b)&&base(a)!=='zh');
const here=()=>document.querySelectorAll('.note[data-note] .note-copy');
const clean=s=>typeof s==='string'&&s.trim()&&s.length<=4800;
function remember(key,s){
  if(cache.size>=90)cache.delete(cache.keys().next().value);
  cache.set(key,s);
}
let pending=[],working=0;
function drain(){
  while(working<2&&pending.length){
    const fn=pending.shift();working++;
    fn().catch(()=>{}).finally(()=>{working--;drain()});
  }
}
const supported=(api)=>typeof api?.availability==='function'&&typeof api.create==='function';
function translate(source,manualFrom,download=false,once=false){
  const data=known.get(source);
  if(!data||!source.isConnected||!source.closest('.note[data-note]'))return;
  data.ctrl?.abort();
  const ctrl=new AbortController(),signal=ctrl.signal;
  data.ctrl=ctrl;
  const original=data.text,target=ui.language,prior=data.box;
  const active=()=>!signal.aborted&&data.ctrl===ctrl&&source.isConnected&&ui.language===target;
  const box=el('div','public-reader');
  data.box=box;source.hidden=false;
  if(prior)prior.replaceWith(box);else source.after(box);
  const result=el('p','r-output');
  result.dir='auto';result.translate=false;result.lang=target;
  function publish(text){
    if(!active())return;
    if(!clean(text)||text.trim()===original.trim()){box.remove();data.box=null;return}
    source.hidden=true;
    const btn=field('button','original');
    result.textContent=text;btn.type='button';btn.setAttribute('aria-pressed','false');
    btn.onclick=()=>{
      result.hidden=!result.hidden;source.hidden=!result.hidden;
      ui.bind(btn,result.hidden?'r.translated':'r.original');
      btn.setAttribute('aria-pressed',String(result.hidden));
    };
    box.replaceChildren(result,field('small','globe.translated'),btn);
  }
  function choice(reason,detected,canDownload=false){
    if(!active())return;
    const more=el('details','r-translator');
    more.append(field('summary',canDownload?'download':'translateNow'));
    if(reason!==t('translateNow'))more.append(el('small','r-reason',reason));
    if(!supported(window.Translator)){
      more.append(field('small','support','r-limits'));box.replaceChildren(more);return;
    }
    const l=el('label'),pick=optionList(detected||manualFrom|| (target==='en'?'ja':'en'));
    l.append(field('span','globe.from'),pick);
    const go=field('button','translateNow');go.type='button';
    go.onclick=()=>translate(source,pick.value,false,true);
    more.append(l,go);
    if(canDownload){
      const dl=field('button','download');dl.type='button';
      dl.onclick=()=>translate(source,detected||manualFrom,true,true);
      more.append(dl);
    }
    more.append(field('small','localOnly'));box.replaceChildren(more);
    if(once)more.open=true;
  }
  function ignore(){if(active()){box.remove();data.box=null}}
  if(!automatic&&!once){choice(t('translateNow'));return}
  const key=target+'\n'+(manualFrom||'')+'\n'+original;
  if(cache.has(key)){publish(cache.get(key));return}
  const quick=offline(original,target,manualFrom);
  if(quick!==null){
    if(quick===original)ignore();else publish(quick);
    return;
  }
  const local=window.Translator,lang=window.LanguageDetector;
  if(!supported(local)){choice(t('notReady'));return}
  box.replaceChildren(field('small','globe.busy'));
  // Never fetch a model merely by opening a post. A missing pack has its
  // own user gesture. No content is sent to an external translation service.
  async function consume(){
    if(!active())return;
    let detector,translator,from=manualFrom;
    const options={signal};
    try{
      if(!from){
        if(!supported(lang))return choice(t('notReady'));
        if(!download){
          const status=await lang.availability();
          if(status!=='available')return choice(t('notReady'),null,status==='downloadable');
        }
        if(!active())return;
        detector=await lang.create(options);
        const leaders=await detector.detect(original,options);
        const best=leaders[0];
        if(!best||best.confidence<0.55||!best.detectedLanguage||best.detectedLanguage==='und')
          return choice(t('notReady'));
        from=best.detectedLanguage;
      }
      if(!active())return;
      if(same(from,target))return ignore();
      const pair={sourceLanguage:from,targetLanguage:target};
      if(!download){
        const status=await local.availability(pair);
        if(status!=='available')return choice(t('notReady'),from,status==='downloadable');
      }
      if(!active())return;
      translator=await local.create({...pair,signal});
      if(!active())return;
      const result=await translator.translate(original,options);
      if(!active())return;
      if(clean(result))remember(key,result);else return choice(t('notReady'),from);
      publish(result);
      if(download&&automatic)refresh(source);
    }catch{if(active())choice(t('notReady'),from)}
    finally{try{detector?.destroy()}catch{}try{translator?.destroy()}catch{}}
  }
  if(download||once)consume();else {pending.push(consume);drain()}
}
function refresh(except){
  for(const source of here())if(source!==except)translate(source);
}
const register=(source,text)=>{
  if(typeof text!=='string'||!text.trim()||text.length>1800||!source.matches('p.note-copy'))return;
  known.set(source,{text});
  queueMicrotask(()=>translate(source));
};
Object.defineProperty(window,'cawPublicReading',{value:Object.freeze({register})});
document.addEventListener('caw:language',()=>queueMicrotask(()=>refresh()));
window.addEventListener('pagehide',()=>{
  pending=[];cache.clear();
  for(const n of here())known.get(n)?.ctrl?.abort();
});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
})();

// A reader can change the page character separately from contrast and art.
// Remember only the layout, never a page, selected thread or public profile.
(()=>{
'use strict';
const ui=window.cawLanguage,root=document.documentElement,view=document.getElementById('reading-mode');
if(!ui||!view)return;
const palettes=['Gothic','Tablet','Wire','Folio','Mono'];
let index=0;
try{index=Math.max(0,palettes.indexOf(localStorage.getItem('caw.letterpress.v1')))}catch{}
const tools=document.createElement('div');tools.className='letterpress';
tools.setAttribute('role','group');
tools.append(ui.bind(document.createElement('span'),'r.style'));
const modes=palettes.map((name,i)=>{
  const b=ui.bind(document.createElement('button'),'r.paper.'+name.toLowerCase());
  b.type='button';b.dataset.style=name.toLowerCase();
  b.onclick=()=>{
    index=i;
    try{localStorage.setItem('caw.letterpress.v1',name)}catch{}
    paint();
  };
  tools.append(b);return b;
});
const swap=document.createElement('button');swap.type='button';swap.id='letter-shade';
swap.onclick=()=>document.querySelector('#paper-mode')?.click();
tools.append(swap);
document.querySelector('#main .hero .actions,#main .mast .actions')?.after(tools);
function paint(){
  const mode=root.dataset.reading;
  tools.hidden=!mode;
  tools.setAttribute('aria-label',ui.message('r.style'));
  root.dataset.paper=palettes[index].toLowerCase();
  for(const [i,b] of modes.entries())b.setAttribute('aria-pressed',String(i===index));
  ui.bind(swap,mode==='dark'?'home.light':'home.dark');
}
document.addEventListener('caw:language',paint);
new MutationObserver(paint).observe(root,{attributeFilter:['data-reading']});
paint();
})();
