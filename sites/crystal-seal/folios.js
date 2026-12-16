// Pictures under the original headings on the two paired homepages.
// This file is appended by the builder to the self-hosted reading script.
(()=>{
  "use strict";
  const art=__ROYAL_PRINTS__;
  const root=document.documentElement;
  const base=new URL('.',document.currentScript.src);
  const entries=[];
  let sheet=null, previous=null;
  const msg=(key,args)=>window.cawLanguage.message(key,args);
  function close(){
    if(!sheet)return;
    const dialog=sheet, opener=previous;
    sheet=previous=null;
    if(dialog.open)dialog.close();
    dialog.remove();
    if(opener?.isConnected && opener.getClientRects().length)opener.focus({preventScroll:true});
  }
  function show(item){
    if(sheet||item.button.hidden)return;
    const label=item.label();
    const dialog=document.createElement('dialog');
    const pane=document.createElement('figure');
    const caption=document.createElement('figcaption');
    const title=document.createElement('span');
    const exit=document.createElement('button');
    const picture=new Image();
    sheet=dialog;
    previous=item.button;
    dialog.className='folio-view';
    dialog.setAttribute('aria-label',msg('theme.illustration',{name:label}));
    picture.width=1080;
    picture.height=400;
    picture.src=item.src;
    picture.alt=msg('theme.illustration',{name:label});
    title.textContent=label;
    exit.type='button';
    exit.autofocus=true;
    exit.textContent=msg('read.close');
    exit.addEventListener('click',close);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
    dialog.addEventListener('close',()=>{if(dialog===sheet)close()});
    dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
    caption.append(title,exit);
    pane.append(picture,caption);
    dialog.append(pane);
    document.body.append(dialog);
    dialog.showModal();
  }
  function refresh(){
    const active=root.dataset.theme==='king' && !root.hasAttribute('data-reading');
    if(!active)close();
    for(const entry of entries){
      entry.button.hidden=!active;
      if(!active)continue;
      entry.button.setAttribute('aria-label',msg('theme.zoom',{name:entry.label()}));
      if(!entry.image.hasAttribute('src'))entry.image.src=entry.src;
    }
  }
  function mount(){
    if(!window.cawLanguage||!document.getElementById('gate'))return;
    for(const [id,file] of art){
      const host=document.getElementById(id);
      if(!host)continue;
      const note=host.querySelector('h2,summary,[data-msg="nav.preview"]');
      if(!note||host.querySelector('.folio-print'))continue;
      const label=()=>note.textContent.trim();
      const image=new Image();
      image.width=1080;
      image.height=400;
      image.alt='';
      image.loading='lazy';
      image.decoding='async';
      image.fetchPriority='low';
      const button=document.createElement('button');
      button.hidden=true;
      button.type='button';
      button.dataset.plate=id;
      button.className='folio-print';
      button.setAttribute('aria-haspopup','dialog');
      const entry={label,image,button,src:new URL(file,base).href};
      button.append(image);
      button.addEventListener('click',()=>show(entry));
      if(id==='contribute')note.before(button);
      else note.after(button);
      entries.push(entry);
    }
    refresh();
    new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-theme','data-reading']});
    document.addEventListener('caw:language',()=>{close();refresh()});
    window.addEventListener('hashchange',close);
    window.addEventListener('pagehide',close);
  }
  if(document.readyState==='loading'||document.readyState==='interactive')
    document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
