// Enhance the existing text reader without duplicating posts or their actions.
// Each step draws text from the current list. No HTML import or media fetch.
;(()=>{
  'use strict';
  const reader=document.querySelector('dialog.veil-reader');
  const main=document.getElementById('main');
  if(!reader||!main)return;
  const author=reader.querySelector('#veil-author');
  const text=reader.querySelector(':scope > p[dir=auto]');
  const status=reader.querySelector('.veil-status');
  const close=reader.querySelector('.veil-bar button');
  if(!author||!text||!status||!close)return;
  function part(tag,cls,value){
    const node=document.createElement(tag);
    node.className=cls;
    if(value)node.textContent=value;
    return node;
  }
  const page=part('div','folio-page');
  const date=part('div','folio-detail');
  const source=part('div','folio-context');
  const controls=part('div','folio-controls');
  const counter=part('output','folio-count');
  const previous=part('button','folio-back','Previous');
  const next=part('button','folio-forward','Next');
  previous.type=next.type='button';
  controls.setAttribute('role','group');
  controls.setAttribute('aria-label','Loaded posts');
  counter.setAttribute('aria-live','polite');
  controls.append(previous,counter,next);
  page.tabIndex=0;
  page.setAttribute('role','region');
  page.setAttribute('aria-labelledby',author.id);
  status.id='folio-status';
  reader.setAttribute('aria-describedby',status.id);
  reader.classList.add('folio');
  reader.append(page);
  page.append(author,date,status,text,source);
  let group,at;
  const candidates=()=>group?[...group.querySelectorAll(':scope > article.note[data-note]')]
    .filter(row=>row.querySelector('.veil-open')&&row.querySelector(':scope > p[dir=auto]')):[];
  function show(row){
    const entries=candidates();
    const index=entries.indexOf(row);
    if(index===-1||!row.isConnected){reader.close();return;}
    at=row;
    const byline=row.querySelector('.by a');
    // Skip the portrait's fallback initial. Keep only the visible handle.
    const name=[...byline.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE)
      .map(n=>n.textContent).join('').trim();
    if(!name){reader.close();return;}
    author.textContent=name;
    text.textContent=row.querySelector(':scope > p[dir=auto]').textContent;
    const section=row.querySelector('.note-source a:last-child')?.textContent;
    const when=row.querySelector('.by time')?.textContent;
    date.textContent=[section,when].filter(Boolean).join(' · ');
    const photos=row.querySelectorAll('.note-photos img').length;
    source.textContent=photos?(photos===1?'One photo':photos+' photos')+' on the original post.':'';
    previous.disabled=index===0;
    next.disabled=index===entries.length-1;
    if(entries.length>1&&!controls.isConnected)reader.append(controls);
    counter.textContent=(index+1)+' of '+entries.length;
    reader.scrollTop=page.scrollTop=0;
  }
  // The existing button owns showModal, Escape, hash changes and focus return.
  main.addEventListener('click',event=>{
    const trigger=event.target.closest('.veil-open');
    if(!trigger||!reader.open)return;
    group=at=null;
    controls.remove();
    date.textContent=source.textContent=counter.textContent='';
    page.scrollTop=0;
    const row=trigger.closest('article.note[data-note]');
    if(row){group=row.parentElement;show(row);}
  });
  function step(direction){
    const rows=candidates();
    const index=rows.indexOf(at);
    if(index===-1){reader.close();return;}
    if(rows[index+direction]){
      show(rows[index+direction]);
      page.focus({preventScroll:true});
    }
  }
  previous.onclick=()=>step(-1);
  next.onclick=()=>step(1);
  reader.addEventListener('keydown',event=>{
    if(!controls.isConnected||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.key!=='ArrowRight'&&event.key!=='ArrowLeft')return;
    event.preventDefault();
    step(event.key==='ArrowRight'?1:-1);
  });
  // A route change or Journal refresh invalidates the reading position.
  new MutationObserver(()=>{
    if(reader.open&&at&&!at.isConnected)reader.close();
  }).observe(main,{childList:true,subtree:true});
  // Native close events are queued. A quick reopen must not let an earlier
  // cleanup empty the new post or steal focus from the new Close button.
  const finish=reader.onclose;
  reader.onclose=function(event){
    if(reader.open)return;
    finish.call(reader,event);
    controls.remove();
    group=at=null;
    date.textContent=source.textContent=counter.textContent='';
  };
})();
