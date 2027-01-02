// Static, draft presentation text only. No requests or stored preferences.
// The existing language selector owns the language and writing direction.
(()=>{
  'use strict';
  const tours=/*CATALOG*/null;
  const slots=[...document.querySelectorAll('[data-tour-text]')];
  function update(){
    const code=document.documentElement.lang;
    const rows=Object.hasOwn(tours,code)?tours[code]:tours.en;
    for(const span of slots){
      const s=rows[span.dataset.tourText];
      if(typeof s==='string'&&s!==span.textContent)span.textContent=s;
      if(rows===tours.en&&code!=='en')span.lang='en';
      else span.removeAttribute('lang');
    }
  }
  document.addEventListener('caw:language',update);
  function reveal(){
    if(location.hash!=='#first-steps')return;
    const panel=document.getElementById('first-steps');
    if(panel)panel.open=true;
  }
  window.addEventListener('hashchange',reveal);
  update();
  reveal();
})();
