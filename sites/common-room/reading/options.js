// Source preference is keyed by reading language. No author, post or thread
// enters storage. The reader can undo the choice or change a single post.
function selectedDefault(lang){
  const id=read('fallback.'+lang+'.v1');
  return id!==lang&&names.some(([k])=>id===k)?id:'';
}

function configure(){
  const heading=$('#language-sheet .r-limits');
  if(!canSeePublic||!heading||!supported(window.Translator))return;
  const section=el('details','language-tools');
  const summary=field('summary','device');
  const label=el('label'),holder=el('div','source-slot');
  const status=el('small','pack-status');
  status.setAttribute('role','status');
  const download=field('button','download','request-pack');
  download.type='button';download.hidden=true;
  label.append(field('span','fallback'),holder);
  section.append(summary,label,status,download);
  heading.after(section);
  let ticket=0,selection,ctrl;
  const show=k=>{status.textContent=k?t(k):'';status.hidden=!k};
  function reset(){
    ++ticket;ctrl?.abort();
    selection=optionList(selectedDefault(ui.language));
    const current=selection.value;
    for(const n of [...selection.options])if(n.value===ui.language)n.remove();
    selection.insertBefore(new Option(t('automatic'),''),selection.firstChild);
    selection.value=current;
    selection.id='source-default';
    holder.replaceChildren(selection);
    selection.onchange=()=>{
      write('fallback.'+ui.language+'.v1',selection.value);
      cache.clear();
      refresh();
      look(false);
    };
    download.onclick=()=>look(true);
    look(false);
  }
  async function look(explicit){
    const id=++ticket;
    ctrl?.abort();ctrl=new AbortController();
    download.hidden=true;
    const sourceLanguage=selection.value,targetLanguage=ui.language;
    if(!sourceLanguage||!section.open){show('');return}
    const pair={sourceLanguage,targetLanguage};
    const api=window.Translator;
    let translator;
    const valid=()=>ticket===id&&section.open&&targetLanguage===ui.language;
    show('preparing');
    try{
      if(explicit){
        // Create during the original gesture, without awaiting another call.
        translator=await api.create({...pair,signal:ctrl.signal});
        if(!valid())return;
        show('ready');
        if(automatic)refresh();
        return;
      }
      const state=await api.availability(pair);
      if(!valid())return;
      if(state==='available')show('ready');
      else if(state==='downloadable'){show('');download.hidden=false}
      else show(state==='downloading'?'preparing':'unsupported');
    }catch{
      if(valid()){show('notReady');download.hidden=!explicit}
    }finally{try{translator?.destroy()}catch{}}
  }
  section.ontoggle=()=>look(false);
  document.addEventListener('caw:language',reset);
  window.addEventListener('pagehide',()=>{++ticket;ctrl?.abort()});
  reset();
}
configure();
