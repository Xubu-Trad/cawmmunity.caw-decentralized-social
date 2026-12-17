// All results come from the current page. Never send a query, save a post
// body, or turn the local list into account data. Only numeric links persist.
(() => {
  'use strict';
  const main=document.querySelector('#main');
  if(!main || !window.cawLanguage)return;
  const words=__LIBRARY_TEXT__;
  const text=i=>(words[document.documentElement.lang]||words.en)[i];
  const store='caw.reading.public-links.v1';
  const valid=n=>Number.isSafeInteger(n)&&n>0;
  const fold=t=>t.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
  const node=(tag,cls,title)=>{
    const e=document.createElement(tag);e.className=cls;
    if(tag==='button')e.type='button';
    if(title)e.textContent=title;
    return e;
  };
  const icon=type=>{
    const ns='http://www.w3.org/2000/svg';
    const el=document.createElementNS(ns,'svg');
    el.setAttribute('viewBox','0 0 24 24');
    el.setAttribute('aria-hidden','true');
    el.setAttribute('focusable','false');
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d',type==='find'?'M16.8 16.8 22 22M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0Z':
      type==='remove'?'M5 5 19 19M19 5 5 19':'M5 3H19V21L12 16L5 21Z');
    el.append(line);
    return el;
  };
  function saved(){
    try{
      const s=localStorage.getItem(store);
      if(s===null)return [];
      if(s.length>2500)return null;
      const ids=JSON.parse(s);
      if(Array.isArray(ids)&&ids.length<=100&&ids.every(valid)&&new Set(ids).size===ids.length)return ids;
    }catch{}
    return null;
  }
  function change(id,on){
    let ids=saved();
    if(!ids||!valid(id))return false;
    ids=ids.filter(k=>k!==id);
    if(on)ids.unshift(id);
    if(ids.length>100)return false;
    try{
      if(ids.length)localStorage.setItem(store,JSON.stringify(ids));
      else localStorage.removeItem(store);
      return saved()?.includes(id)===on;
    }catch{return false}
  }
  function reveal(el){
    if(!el?.isConnected)return;
    if(el.matches('details'))el.open=true;
    const to=el.matches('details')?el.querySelector('summary'):el;
    if(!to.hasAttribute('tabindex')&&!to.matches('summary'))to.tabIndex=-1;
    to.focus({preventScroll:true});
    to.scrollIntoView({block:'center',behavior:'instant'});
    to.toggleAttribute('data-reader-hit',true);
    setTimeout(()=>to.removeAttribute('data-reader-hit'),1800);
  }
  function item(el){
    const name=el.querySelector('.by a[href^="#journal/u/"]')?.getAttribute('href').split('/').at(-1)||'';
    const body=el.querySelector(':scope > p[dir=auto]')?.textContent||'';
    const alt=Array.from(el.querySelectorAll('.note-photos img[alt]'),i=>i.alt).join(' ');
    const what=[body,alt].filter(Boolean).join(' ').trim();
    return {el,id:Number(el.dataset.note),name:'@'+name,title:what};
  }
  function topics(){
    const els=main.querySelectorAll('#quickstart h2,#architecture h2,#evidence h2,#sources h2,#rehearsal h2,#words');
    return Array.from(els,el=>({
      el,title:el.querySelector('summary')?.textContent||el.textContent,
      content:el.matches('details')?el.textContent:el.parentElement.textContent
    }));
  }
  function mount(scope,guide=false){
    if(!scope||scope.querySelector('.leaf-search'))return;
    const head=guide?scope.querySelector('#quickstart'):scope.querySelector('.live-heading');
    if(!head)return;
    const box=node('section','leaf-search'+(guide?' leaf-index':''));
    box.setAttribute('role','search');
    const bar=node('div','leaf-bar'),entry=node('label','leaf-input');
    const field=node('input','leaf-query');
    field.type='search';field.autocomplete='off';field.maxLength=120;field.spellcheck=false;
    field.setAttribute('autocapitalize','off');field.setAttribute('enterkeyhint','search');
    field.setAttribute('dir','auto');
    entry.append(icon('find'),field);
    const tray=node('button','leaf-tray'),notice=node('p','leaf-note'),count=node('p','leaf-count');
    const list=node('ul','leaf-list');
    count.setAttribute('role','status');
    notice.setAttribute('role','status');
    const link=node('a','leaf-audit');
    link.href='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/parts/README.md';
    link.target='_blank';link.rel='noopener noreferrer';
    bar.append(entry,guide?link:tray);
    box.append(bar,notice,count,list);
    head.after(box);
    const rows=guide?[]:Array.from((scope.closest('.commons')||scope).querySelectorAll('article.note[data-note]'));
    const controls=[];
    let shelf=false,error=false;
    const describe=(button,id,pressed)=>{
      const label=text(pressed?4:3)+' · #'+id;
      button.title=label;button.setAttribute('aria-label',label);
      button.setAttribute('aria-pressed',String(pressed));
      button.lastElementChild.textContent=text(pressed?2:10);
    };
    function update(){
      const ids=guide?[]:saved();
      const keep=ids||[];
      const q=fold(field.value);
      const title=text(guide?1:0);
      field.placeholder=title;field.setAttribute('aria-label',title);box.setAttribute('aria-label',title);
      if(guide)link.textContent=text(9)+' ↗';
      else{
        tray.setAttribute('aria-expanded',String(shelf));
        const number=node('bdi','leaf-number',String(keep.length));
        tray.replaceChildren(icon('save'),node('span','',text(2)),number);
        for(const {id,button,feedback} of controls){
          const on=keep.includes(id);
          describe(button,id,on);
          if(!feedback.hidden){
            feedback.hidden=!error&&!on;
            feedback.textContent=error?text(8):on?text(5):'';
          }
        }
      }
      const shown=guide?topics():rows.filter(row=>row.isConnected).map(item);
      let found=[];
      if(shelf){
        const map=new Map(shown.map(record=>[record.id,record]));
        found=keep.map(id=>map.get(id)||{id});
      }else if(q){
        found=shown.filter(x=>fold(guide?x.content:x.name+' '+x.title).includes(q));
      }
      notice.hidden=!(shelf||error);
      notice.textContent=error||(shelf&&ids===null)?text(8):shelf?text(5):'';
      count.hidden=!(q||shelf)||(shelf&&ids===null);
      count.textContent=count.hidden?'':found.length?text(11)+' · '+found.length:text(shelf?7:6);
      list.hidden=!found.length;
      const fragment=document.createDocumentFragment();
      for(const x of found){
        const row=node('li','leaf-line');
        const local=!!x.el;
        const dest=node(local?'button':'a','leaf-hit');
        if(local)dest.onclick=()=>reveal(x.el);
        else dest.href='#journal/post/'+x.id;
        if(!guide){
          const handle=node('bdi','leaf-name',x.name||'#'+x.id);
          handle.dir='ltr';handle.translate=false;dest.append(handle);
        }
        if(x.title){
          const label=node('bdi','leaf-excerpt',Array.from(x.title).slice(0,100).join(''));
          label.dir='auto';label.translate=false;dest.append(label);
        }
        row.append(dest);
        if(shelf){
          const close=node('button','leaf-remove');
          close.setAttribute('aria-label',text(4)+' · #'+x.id);close.title=text(4);
          close.append(icon('remove'));
          close.onclick=()=>{
            const i=Array.from(list.children).indexOf(row);
            error=!change(x.id,false);
            update();
            (list.children[Math.min(i,list.children.length-1)]?.querySelector('.leaf-remove')||tray).focus();
          };
          row.append(close);
        }
        fragment.append(row);
      }
      list.replaceChildren(fragment);
    }
    for(const row of rows){
      const id=Number(row.dataset.note);
      const place=row.querySelector('.note-actions');
      if(!valid(id)||!place||place.querySelector('.leaf-save'))continue;
      const button=node('button','leaf-save');
      const feedback=node('small','leaf-feedback');
      feedback.hidden=true;feedback.setAttribute('role','status');
      button.append(icon('save'),node('span','leaf-caption'));
      controls.push({id,button,feedback});
      button.onclick=()=>{
        const on=button.getAttribute('aria-pressed')!=='true';
        const ok=change(id,on);
        feedback.hidden=ok&&!on;
        feedback.textContent=ok?(on?text(5):''):text(8);
        error=!ok;
        update();
      };
      place.append(button,feedback);
    }
    field.addEventListener('input',()=>{shelf=error=false;update()});
    field.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='Enter'&&!shelf){
        e.preventDefault();list.querySelector('.leaf-hit')?.click();
      }
    });
    tray.onclick=()=>{shelf=!shelf;field.value='';error=false;update()};
    box.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing&&(field.value||shelf)){
        e.preventDefault();e.stopPropagation();field.value='';shelf=error=false;update();field.focus();
      }
    });
    box.addEventListener('reader:refresh',()=>{error=false;update()});
    update();
  }
  function attach(){
    if(main.querySelector('.welcome#quickstart'))mount(main,true);
    for(const scope of main.querySelectorAll('.live-grid'))mount(scope);
  }
  function refresh(){
    for(const el of main.querySelectorAll('.leaf-search'))el.dispatchEvent(new Event('reader:refresh'));
  }
  attach();
  document.addEventListener('caw:before-list',()=>queueMicrotask(attach));
  document.addEventListener('caw:language',()=>queueMicrotask(refresh));
  window.addEventListener('pageshow',refresh);
  window.addEventListener('storage',e=>{if(e.key===store||e.key===null)refresh()});
})();
