// A reading surface for posts already shown in a conversation. The hosted
// page owns all replies, attachments, sign-in, paging and reaction controls.
(() => {
  'use strict';
  const main=document.querySelector('#main');
  if(!main || typeof HTMLDialogElement==='undefined') return;
  function node(tag,cls,content){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(content)el.textContent=content;
    return el;
  }
  function button(label){
    const action=node('button','lantern-action',label);
    action.type='button';
    return action;
  }
  const panel=node('dialog','lantern');
  const top=node('div','lantern-bar');
  const title=node('h2',null,'Conversation');
  title.id='lantern-title';
  panel.setAttribute('aria-labelledby',title.id);
  panel.setAttribute('aria-describedby','lantern-source');
  const close=button('Close');
  close.autofocus=true;
  close.onclick=()=>panel.close();
  top.append(title,close);
  const source=node('p','lantern-source');
  source.id='lantern-source';
  const list=node('ol','lantern-list');
  const steps=node('div','lantern-steps');
  const previous=button('Previous'),next=button('Next');
  const count=node('output');
  count.setAttribute('aria-live','polite');
  steps.append(previous,count,next);
  panel.append(top,source,list,steps);
  // Mount before motion.js subscribes to dialog changes so the sky rests.
  document.body.append(panel);

  const open=button('Read thread');
  open.setAttribute('aria-haspopup','dialog');
  let at=0;
  function select(index){
    if(index<0 || index>=list.children.length)return;
    const entry=list.children[index];
    for(const el of list.children)el.removeAttribute('aria-current');
    entry.setAttribute('aria-current','true');
    at=index;
    count.textContent=(index+1)+' / '+list.children.length;
    previous.disabled=!index;
    next.disabled=index===list.children.length-1;
    if(document.activeElement===document.body || document.activeElement?.disabled)
      (index?previous:next).focus({preventScroll:true});
    entry.scrollIntoView({block:'start',behavior:'instant'});
  }
  previous.onclick=()=>select(at-1);
  next.onclick=()=>select(at+1);
  function conversation(){
    const sample=main.querySelector('.reader:not([hidden]) .reader-thread');
    if(sample)return {sample:true,target:sample.querySelector('.reader-note'),
      rows:[...sample.querySelectorAll(':scope > article.reader-entry')]};
    if(!location.hash.startsWith('#journal/post/'))return;
    const lead=main.querySelector('.reader:not([hidden]) .live-grid > div > article.note');
    if(!lead || location.hash!=='#journal/post/'+lead.dataset.note)return;
    const group=lead.parentElement;
    const matching=[...group.querySelectorAll(':scope > .notes > article.note')].filter(row=>
      row.querySelector('.note-source a')?.getAttribute('href')===location.hash);
    return {target:group.querySelector(':scope > .live-heading'),rows:[lead,...matching]};
  }

  open.onclick=()=>{
    const thread=conversation();
    if(!thread || thread.rows.length<2)return;
    const items=[];
    for(const row of thread.rows){
      const author=row.querySelector('.reader-byline a,.by a');
      if(!author)return;
      const item=node('li');
      const name=node('h3',null,author.textContent.trim());
      name.dir='auto';
      item.append(name);
      const body=row.querySelector(':scope > p[dir=auto]');
      if(body){
        const text=node('p',null,body.textContent);
        text.dir='auto';
        item.append(text);
      }
      if(row.querySelector('.note-photos'))item.append(node('small',null,'Photos on the original post'));
      items.push(item);
    }
    source.textContent=thread.sample?'Scripted sample · Fictional names. No ownership or payments verified.':
      'Hosted Journal · Loaded replies only. Site profiles do not prove NFT ownership. Photos and reactions stay on the original posts.';
    list.replaceChildren(...items);
    panel.showModal();
    select(0);
    panel.scrollTop=0;
    close.focus({preventScroll:true});
  };
  panel.onclose=()=>{
    list.replaceChildren();
    if(open.isConnected)open.focus({preventScroll:true});
  };
  window.addEventListener('hashchange',()=>panel.close());

  function refresh(){
    if(panel.open && !open.isConnected)panel.close();
    const thread=conversation();
    if(!thread?.target || thread.rows.length<2){open.remove();return;}
    if(open.parentNode!==thread.target)thread.target.append(open);
  }
  new MutationObserver(refresh).observe(main,{childList:true,subtree:true});
  refresh();
})();
