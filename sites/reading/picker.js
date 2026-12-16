// The build supplies languageNames and the actual list of installed catalogs.
// This file is also used by the standalone decision reader and the local Ledger.
function installLanguages(ui,installed,rows){
  const root=document.documentElement;
  const make=(tag,cls)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    return el;
  };
  const labels=new Map(rows.map(row=>[row[0],row]));
  const pickers=[];
  const sync=()=>{
    const current=ui.language;
    root.dir=labels.get(current)[3];
    for(const [btn,el,flag] of pickers){
      el.textContent=labels.get(current)[1];
      el.lang=current;
      flag.hidden=current==='en';
      flag.textContent=ui.message('globe.smallDraft');
      btn.setAttribute('aria-label',ui.message('nav.lang')+' · '+el.textContent);
    }
  };
  const dialog=make('dialog','language-sheet');
  dialog.id='language-sheet';
  dialog.setAttribute('aria-labelledby','language-heading');
  dialog.translate=false;
  const label=(tag,key)=>ui.bind(make(tag),key);
  const heading=make('div','language-heading');
  const h=label('h2','nav.lang');h.id='language-heading';
  const close=label('button','globe.close');close.type='button';
  const input=make('input'); input.type='search'; input.autocomplete='off';
  input.id='language-search';input.dir='auto'; input.spellcheck=false;
  input.setAttribute('data-hint','globe.search'); input.setAttribute('data-access','globe.search');
  const results=make('div','language-list');
  results.setAttribute('role','group');results.id='language-options';
  results.dataset.access='nav.lang';input.setAttribute('aria-controls',results.id);
  const status=make('p','language-state');status.setAttribute('role','status');
  const note=label('p','globe.note');
  const waiting=make('details','language-next');
  const summary=label('summary','globe.planned');
  const names=make('div','planned-names');
  const contribute=label('a','globe.help');
  contribute.href='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/0a5f299bef2447eab04d7d8f119fc832c0a02987/sites/reading/TRANSLATING.md';
  contribute.rel='noreferrer';contribute.target='_blank';
  waiting.append(summary,names);
  heading.append(h,close);
  dialog.append(heading,input,results,status,waiting,note,contribute);
  document.body.append(dialog);
  let restore;
  function dismiss(){
    if(!dialog.open)return;
    dialog.close();
    // The browser queues a close event. Restore now, once, so that the
    // delayed event cannot steal a reader's next focus or scroll position.
    returnFocus();
  }
  function openedBy(btn){
    restore={btn,x:scrollX,y:scrollY,href:location.href};
    input.value='';waiting.open=false;ui.refresh(dialog);
    display();
    dialog.showModal();
    input.focus({preventScroll:true});
  }
  for (const host of new Set([...document.querySelectorAll('button[data-language]')].map(x=>x.parentElement))){
    const btn=make('button','choose-language');
    btn.type='button';
    btn.setAttribute('aria-haspopup','dialog');
    btn.setAttribute('aria-controls',dialog.id);
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
    const line=document.createElementNS(icon.namespaceURI,'path');
    line.setAttribute('d','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20M4.3 6c4.3 2.7 11.1 2.7 15.4 0M4.3 18c4.3-2.7 11.1-2.7 15.4 0');
    icon.append(line);
    const name=make('bdi');
    const flag=make('small','translation-flag');
    btn.append(icon,name);
    btn.onclick=()=>openedBy(btn);
    host.classList.add('language-holder');
    host.replaceChildren(btn,flag);
    pickers.push([btn,name,flag]);
  }
  const normalize=s=>s.normalize('NFKD').toLowerCase().replace(/[\u0640\u064b-\u065f\u0300-\u036f\u200c\u200d]/g,'')
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک').trim();
  function display(){
    const q=normalize(input.value);
    results.replaceChildren();names.replaceChildren();
    for(const [id,name,alias,dir] of rows){
      if(!normalize(id+' '+name+' '+alias).includes(q))continue;
      const item=make('bdi');item.lang=id;item.dir=dir;item.textContent=name;
      if(!installed.includes(id)){names.append(item);continue;}
      const btn=make('button');
      btn.type='button';
      btn.dataset.pick=id;
      btn.setAttribute('aria-pressed',String(id===ui.language));
      const caption=label('small',id==='en'?'globe.source':'globe.draft');
      btn.append(item,caption);
      btn.onclick=()=>{
        ui.switchTo(id,true);
        dismiss();
      };
      results.append(btn);
    }
    waiting.hidden=!names.childElementCount;
    if(q)waiting.open=!!names.childElementCount;
    status.textContent=results.childElementCount||names.childElementCount?'':ui.message('globe.none');
  }
  input.oninput=display;
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      (e.key==='ArrowDown'?results.firstElementChild:results.lastElementChild)?.focus();
    }else if(e.key==='Enter'&&results.childElementCount===1){
      e.preventDefault();results.firstElementChild.click();
    }
  };
  results.onkeydown=e=>{
    if(e.isComposing)return;
    const b=e.target.closest('button');
    if(!b)return;
    const next={ArrowUp:b.previousElementSibling||input,ArrowDown:b.nextElementSibling||results.firstElementChild,
      Home:results.firstElementChild,End:results.lastElementChild}[e.key];
    if(next){e.preventDefault();next.focus();}
  };
  close.onclick=dismiss;
  dialog.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();dismiss();}
  });
  function returnFocus(){
    if(dialog.open||!restore)return;
    const previous=restore;
    restore=null;
    let btn=previous.btn;
    if(btn && !btn.getClientRects().length) btn=pickers[0]?.[0];
    if(btn?.isConnected&&previous.href===location.href){
      btn.focus({preventScroll:true});
      window.scrollTo({left:previous.x,top:previous.y,behavior:'instant'});
    }
  }
  // Native dismissal can bypass our buttons, for example on mobile.
  dialog.addEventListener('close',returnFocus);
  window.addEventListener('hashchange',dismiss);
  document.addEventListener('caw:language',sync);
  sync();
}
