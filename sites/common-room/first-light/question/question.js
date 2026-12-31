// No form, storage, timer or link carrying the reader's answer.
(function questionFive(){
  'use strict';
  const section=document.getElementById('question-05');
  if(!section)return;
  const catalog=__CAW_QUESTION_WORDS__;
  const template=section.querySelector('template');
  let input;
  const action=section.querySelector('button');
  const status=section.querySelector('[role=status]');
  const edit=section.querySelector('details');
  const words=()=>catalog[Object.hasOwn(catalog,document.documentElement.lang)?document.documentElement.lang:'en'];
  let revision=0;
  function update(){
    revision++;
    action.disabled=!input?.value.trim();
    status.textContent='';
  }
  function localize(){
    const labels=words();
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
  // Plain view changes the height of everything above a shared question.
  // Keep a visible heading in view once, without following people who left it.
  const heading=document.getElementById('leaf-question');
  function readingHere(){
    const r=heading.getBoundingClientRect();
    return r.height>0&&r.top>=0&&r.bottom<innerHeight;
  }
  document.addEventListener('change',e=>{
    if(e.target.id!=='reading-mode'||location.hash!=='#question-05'||!readingHere())return;
    requestAnimationFrame(()=>{
      if(location.hash==='#question-05'&&!readingHere()&&!edit.contains(document.activeElement))
        section.scrollIntoView({block:'start',behavior:'instant'});
    });
  },true);
  window.addEventListener('pagehide',clear);
  window.addEventListener('hashchange',()=>{
    if(/^#(?:journal|boards|board|profile)(?:\/|$)/.test(location.hash))clear();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)clear()});
  document.addEventListener('caw:language',localize);
  localize();
})();
