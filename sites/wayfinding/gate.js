
// The header never inspects a post, a form, a wallet or stored account data.
;(() => {
  function prepare(){
    const gate=document.getElementById('gate');
    if(!gate)return;
    const nav=[...gate.querySelectorAll('nav [data-place]')];
    const theme=gate.querySelector('#theme-toggle');
    theme.dataset.sigil='theme';
    const globe=gate.querySelector('.choose-language');
    if(globe)globe.dataset.sigil='globe';
    const buttons=document.querySelectorAll('#shortcuts .trail button');
    if(buttons.length===2){
      buttons[0].dataset.sigil=document.body.dataset.entrance==='codes'||document.body.classList.contains('docs')?'proof':'first';
      buttons[1].dataset.sigil='ledger';
    }
    const menu=gate.querySelector('#gate-more');
    const extra=gate.querySelector('#gate-extra');
    const expanded=()=>menu.getAttribute('aria-expanded')==='true';
    function fold(restore=false){
      if(!expanded())return;
      menu.setAttribute('aria-expanded','false');
      if(restore)menu.focus({preventScroll:true});
    }
    menu.hidden=false;
    gate.dataset.ready='true';
    menu.addEventListener('click',()=>{
      if(expanded())fold();
      else menu.setAttribute('aria-expanded','true');
    });
    gate.addEventListener('keydown',event=>{
      if(event.key==='Escape' && expanded()){
        event.preventDefault();fold(true);
      }
    });
    document.addEventListener('focusin',event=>{
      if(!extra.contains(event.target) && !menu.contains(event.target))fold();
    });
    document.addEventListener('pointerdown',event=>{
      if(!extra.contains(event.target) && !menu.contains(event.target))fold();
    });
    extra.addEventListener('click',event=>{if(event.target.closest('a'))fold()});
    addEventListener('hashchange',()=>fold());
    const view=document.querySelector('.quick-choice');
    if(view)view.dataset.sigil='reading';
    const notes=document.getElementById('changes');
    function reach(fragment,focus){
      const id=fragment.split('/')[0];
      for(const link of nav){
        if(link.dataset.place===id)link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      }
      if(!['release','verify','account-proof','explore','status','privacy','words','changes','language-notes'].includes(fragment))return;
      const target=fragment==='explore'?
        document.querySelector('#explore fieldset.fees') || document.getElementById(fragment):
        document.getElementById(fragment);
      const breakdown=target?.querySelector('details.fee-table');
      if(breakdown)breakdown.open=true;
      if(!target)return;
      // Reveal nested sections even if this arrival comes from a bookmark,
      // an already-current URL, a Board, or the browser's Back button.
      for(let t=target;t;t=t.parentElement)if(t.tagName==='DETAILS')t.open=true;
      requestAnimationFrame(()=>{
        if(location.hash!=='#'+fragment)return;
        const point=target.matches('details')?target.querySelector('summary'):target;
        if(focus && point){
          if(!point.matches('summary'))point.tabIndex=-1;
          point.focus({preventScroll:true});
        }
        target.scrollIntoView({block:'start',behavior:'instant'});
      });
    }
    function current(){reach(location.hash.slice(1),true)}
    addEventListener('hashchange',current);
    addEventListener('pageshow',e=>{if(e.persisted)current()});
    // A second click on the same route does not deliver a hashchange.
    document.addEventListener('click',e=>{
      if(e.defaultPrevented||e.button||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
      const a=e.target.closest('a[href^="#"]');
      if(a && a.hash && a.hash===location.hash)current();
    });
    current();
    // Keep a visitor in their thread while reading release and language notes.
    if(!notes || !window.HTMLDialogElement || typeof HTMLDialogElement.prototype.showModal!=='function')return;
    const sheet=document.createElement('dialog');
    sheet.className='field-dialog';
    sheet.setAttribute('aria-labelledby','change-heading');
    const button=document.createElement('button');
    button.className='field-close';button.type='button';
    button.textContent=gate.dataset.dismiss;
    if(window.cawLanguage) window.cawLanguage.bind(button,'globe.close');
    const slot=document.createElement('div');
    sheet.append(button,slot);
    document.body.append(sheet);
    let returnTo;
    const before=notes.nextSibling,parent=notes.parentElement;
    function leave(){
      if(sheet.open)sheet.close();
      if(!returnTo)return;
      parent.insertBefore(notes,before?.parentElement===parent?before:null);
      const prior=returnTo;returnTo=null;
      if(prior.isConnected)prior.focus({preventScroll:true});
    }
    button.onclick=leave;
    sheet.addEventListener('close',()=>{if(!sheet.open)leave()});
    sheet.addEventListener('cancel',e=>{e.preventDefault();leave()});
    addEventListener('hashchange',()=>{if(sheet.open)leave()});
    for(const a of document.querySelectorAll('.edition-row a[href="#changes"],#gate a[href="#language-notes"]')){
      a.setAttribute('aria-haspopup','dialog');
      a.addEventListener('click',e=>{
        if(e.defaultPrevented||e.button||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
        e.preventDefault();
        returnTo=a;
        slot.append(notes);
        sheet.showModal();sheet.scrollTop=0;
        button.focus({preventScroll:true});
      });
    }
  }
  if(document.readyState==='loading'||document.readyState==='interactive')document.addEventListener('DOMContentLoaded',prepare,{once:true});
  else prepare();
})();
