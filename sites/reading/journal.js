// Optional, local translations for public notes. No remote endpoint, API key,
// model download, account data, observer on a message thread, or disk cache.
(()=>{
  const ui=window.cawLanguage;
  const original=new Map();
  const mark=(tag,id)=>ui.bind(document.createElement(tag),'globe.'+id);
  function control(label,selected){
    const wrap=document.createElement('label');
    const menu=document.createElement('select');
    for(const [id,name,alias,dir] of window.cawReadingNames){
      const opt=document.createElement('option');
      opt.value=id;opt.dir=dir;opt.lang=id;opt.textContent=name;
      menu.append(opt);
    }
    menu.value=selected;
    wrap.append(mark('span',label),menu);
    return wrap;
  }
  function reset(note){
    const state=original.get(note);
    if(!state)return;
    state.operation?.abort();
    state.engine?.destroy?.();state.engine=null;
    state.view.remove();state.notice.remove();
    state.source.hidden=false;
    state.link.disabled=false;
    ui.bind(state.link,'globe.translate');
    original.delete(note);
  }
  async function translate(note,button,source,from,to){
    if(original.has(note)){reset(note);return;}
    const view=document.createElement('p');
    const notice=mark('small','busy');notice.setAttribute('role','status');
    view.dir='auto';view.translate=false;view.lang=to;
    const state={source,link:button,view,notice,operation:new AbortController()};
    original.set(note,state);
    button.disabled=true;source.after(notice,view);
    try{
      const api=globalThis.Translator;
      const opts={sourceLanguage:from,targetLanguage:to};
      if(!api||from===to||await api.availability(opts)!=='available')throw Error();
      if(original.get(note)!==state)return;
      const signal=state.operation.signal;
      const engine=await api.create({...opts,signal});
      if(original.get(note)!==state){engine.destroy?.();return;}
      state.engine=engine;
      const result=await engine.translate(source.textContent,{signal});
      if(!note.isConnected||original.get(note)!==state)return;
      if(typeof result!=='string'||!result.trim())throw Error();
      view.textContent=result;source.hidden=true;
      ui.bind(notice,'globe.translated');
      ui.bind(button,'globe.original');
    }catch{
      if(original.get(note)===state){
        ui.bind(notice,'globe.local');notice.dataset.unavailable='';view.remove();source.hidden=false;
        original.delete(note);
      }
    }finally{
      state.engine?.destroy?.();state.engine=null;
      if(!original.has(note)||original.get(note)===state)button.disabled=false;
    }
  }
  function add(note){
    const source=note.querySelector(':scope > p[translate="no"][dir="auto"]');
    if(!source||!source.textContent||note.querySelector('.public-translation'))return;
    const box=document.createElement('details');box.className='public-translation';
    const more=mark('summary','translate');
    const from=control('from',ui.language==='en'?'ja':'en');
    const to=control('to',ui.language);
    const button=mark('button','translate');button.type='button';
    box.append(more,mark('small','private'),from,to,button);
    button.addEventListener('click',()=>{for(const prev of note.querySelectorAll('[data-unavailable]'))prev.remove();
      translate(note,button,source,from.lastChild.value,to.lastChild.value);});
    box.addEventListener('change',()=>reset(note));
    box.addEventListener('toggle',()=>{if(!box.open)reset(note);});
    source.after(box);
  }
  const selector='article.note[data-note]';
  function discover(){
    for(const note of original.keys())if(!note.isConnected)reset(note);
    for(const root of document.querySelectorAll('.reader,.commons,#journal')){
      for(const note of root.querySelectorAll(selector))add(note);
    }
  }
  let queued=false;
  new MutationObserver(changes=>{
    if(!queued&&changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.nodeType===1 &&
        (n.matches(selector)||n.querySelector(selector))))){
      queued=true;queueMicrotask(()=>{queued=false;discover();});
    }
  }).observe(document.body,{childList:true,subtree:true});
  discover();
  document.addEventListener('caw:language',()=>{
    for(const note of original.keys())reset(note);
    for(const box of document.querySelectorAll('.public-translation,[data-unavailable]'))box.remove();
    discover();
  });
  window.addEventListener('pagehide',()=>{for(const note of original.keys())reset(note);});
})();
