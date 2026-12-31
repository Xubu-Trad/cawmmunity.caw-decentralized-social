// No form, storage, timer or link carrying the reader's answer.
(function questionFive(){
  'use strict';
  const section=document.getElementById('question-05');
  if(!section)return;
  const catalog=__CAW_QUESTION_WORDS__;
  const amounts=__CAW_QUESTION_AMOUNTS__;
  const figures=section.querySelectorAll('caption bdi,td bdi');
  const template=section.querySelector('template');
  let input;
  const action=section.querySelector('button');
  const status=section.querySelector('[role=status]');
  const edit=section.querySelector('details');
  const locale=()=>Object.hasOwn(catalog,document.documentElement.lang)?document.documentElement.lang:'en';
  const words=()=>catalog[locale()];
  let revision=0;
  function update(){
    revision++;
    action.disabled=!input?.value.trim();
    status.textContent='';
  }
  function localize(){
    const labels=words(),values=amounts[locale()];
    figures.forEach((node,i)=>{node.textContent=values[i]});
    for(const el of document.querySelectorAll('[data-q5]'))el.textContent=labels[el.dataset.q5];
    update();
  }
  function clear(){
    if(input){
      input.value='';
      input.remove();
      input=undefined;
    }
    edit.open=false;
    update();
  }
  // Some engines restore even an unnamed autocomplete-off textarea on Back.
  // Keep it out of the document until the sheet is opened and retire it on exit.
  edit.open=false;
  edit.addEventListener('toggle',()=>{
    if(!edit.open||input)return;
    input=template.content.firstElementChild.cloneNode(true);
    template.after(input);
    input.value='';
    input.addEventListener('input',update);
    update();
  });
  // When tabbing into a multi-line field, some engines reveal just its
  // first line. Let native focus scrolling settle before correcting once.
  // Deliberate scrolling, typing or leaving the draft cancels the correction.
  edit.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||event.defaultPrevented||!edit.open||!input)return;
    const field=input,ticket=new AbortController();
    const cancel=()=>ticket.abort();
    for(const type of ['wheel','pointerdown','touchmove','keydown','hashchange','pagehide'])
      window.addEventListener(type,cancel,{capture:true,passive:true,signal:ticket.signal});
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(ticket.signal.aborted)return;
      cancel();
      if(input!==field||!edit.open||document.activeElement!==field||
          document.querySelector('dialog[open]'))return;
      const rect=field.getBoundingClientRect(),view=window.visualViewport;
      const top=(view?.offsetTop??0)+12,room=(view?.height??innerHeight)-24;
      if(room<=0||!rect.height||(rect.top>=top&&rect.bottom<=top+room))return;
      const desiredTop=top+Math.max(0,(room-rect.height)/2);
      window.scrollBy({top:Math.round(rect.top-desiredTop),behavior:'instant'});
    }));
  });
  edit.hidden=false;
  action.addEventListener('click',async()=>{
    if(!edit.open||!input?.value.trim())return;
    const mark=++revision;
    try{
      await navigator.clipboard.writeText(input.value);
      if(mark===revision)status.textContent=words().copied;
    }catch{
      if(mark!==revision||!edit.open)return;
      input.focus();
      input.select();
      status.textContent=words().selected;
    }
  });
  // A first language choice can reflow the entire page above a shared link.
  // A different reading style may load another font after that first reflow.
  // Follow the destination only during this transition, never after user input.
  const heading=document.getElementById('leaf-question');
  const start=document.querySelector('.fl-start');
  let landing;
  const stop=()=>{landing?.abort();landing=undefined};
  function target(){
    return location.hash==='#question-05'?section:
      start&&location.hash==='#'+start.id?start:null;
  }
  function settle(region){
    stop();
    if(!region||edit.contains(document.activeElement))return;
    const ticket=landing=new AbortController();
    const options={capture:true,passive:true,signal:ticket.signal};
    for(const event of ['pointerdown','wheel','touchmove','keydown','hashchange','pagehide'])
      window.addEventListener(event,stop,options);
    const align=()=>{
      if(ticket.signal.aborted)return;
      if(target()!==region||edit.contains(document.activeElement)||
          document.querySelector('dialog[open]')||!region.getClientRects().length){
        stop();return;
      }
      region.scrollIntoView({block:'start',behavior:'instant'});
    };
    requestAnimationFrame(()=>{
      align();
      if(ticket.signal.aborted)return;
      if(document.fonts?.status!=='loading'){stop();return}
      document.fonts.ready.then(()=>requestAnimationFrame(()=>{
        align();
        if(!ticket.signal.aborted)stop();
      }));
    });
  }
  document.addEventListener('caw:entered',()=>settle(target()),{once:true});
  document.addEventListener('change',e=>{
    if(e.target.id!=='reading-mode')return;
    const region=target();
    if(!region)return;
    const r=(region===section?heading:region.querySelector('h2')).getBoundingClientRect();
    if(r.height>0&&r.top>=0&&r.bottom<innerHeight)settle(region);
  },true);
  window.addEventListener('pagehide',clear);
  window.addEventListener('hashchange',()=>{
    if(/^#(?:journal|boards|board|profile)(?:\/|$)/.test(location.hash))clear();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)clear()});
  document.addEventListener('caw:language',localize);
  localize();
})();
