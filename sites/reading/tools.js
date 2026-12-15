// The optional calculator never writes to a profile, storage or a transaction.
(()=>{
  const ui=window.cawLanguage;
  const view=document.getElementById('quick-mode');
  if(view?.labels?.length) {
    view.labels[0].id='quick-mode-label';
    view.setAttribute('aria-labelledby','quick-mode-label');
    const bar=view.closest('#shortcuts');
    if(bar){
      bar.setAttribute('role','region');
      bar.setAttribute('aria-labelledby','quick-mode-label');
    }
  }
  const quick=()=> {
    const small=window.matchMedia('(max-width:700px)').matches;
    const guide=document.body.dataset.entrance==='codes';
    const a=document.querySelector('header nav .switch');
    if(a&&!guide)ui.bind(a,small?'globe.quickGuide':'nav.guide');
    const buttons=document.querySelectorAll('#shortcuts .trail button');
    if(buttons.length===2){
      ui.bind(buttons[0],small?(guide?'globe.quickProof':'globe.quickIntro'):(guide?'edition.proof':'edition.first'));
      ui.bind(buttons[1],small?'globe.quickLedger':'edition.ledger');
    }
  };
  quick();
  window.matchMedia('(max-width:700px)').addEventListener('change',quick);
  const fees=document.querySelector('fieldset.fees');
  if(!fees)return;
  const box=document.createElement('section');box.className='try-amount';
  const ask=ui.bind(document.createElement('label'),'globe.budget');
  ask.htmlFor='example-amount';
  const entry=document.createElement('input');entry.type='text';entry.id=ask.htmlFor;
  entry.dir='ltr';entry.inputMode='decimal';entry.autocomplete='off';entry.maxLength=100;
  const hint=ui.bind(document.createElement('small'),'globe.hint');
  hint.id='amount-help';
  entry.setAttribute('aria-describedby',hint.id);
  const answer=document.createElement('div');
  answer.id='example-result';answer.setAttribute('role','status');
  box.append(ask,entry,hint,answer);
  fees.append(box);
  let language=ui.language,requiresEdit=false;
  function compute(){
    const locale=ui.language;
    entry.placeholder=displayAmount(500005n*10n**17n,locale,false);
    const format=new Intl.NumberFormat(locale);
    let total=0n;
    for(const input of fees.querySelectorAll('input[type=checkbox]')){
      const [a,b]=fees.breakdown[input.name];
      const cost=BigInt(a)+BigInt(b);
      const label=input.closest('label').querySelector('b');
      label.dir='ltr';label.textContent=format.format(cost);
      if(input.checked)total+=cost;
    }
    answer.replaceChildren();
    const old=language;language=locale;
    if(!entry.value){entry.removeAttribute('aria-invalid');return;}
    try{
      if(entry.getAttribute('aria-invalid')==='true' && old!==locale)requiresEdit=true;
      if(requiresEdit)throw Error();
      const before=parseAmount(entry.value,old);
      if(old!==locale)entry.value=displayAmount(before,locale,false);
      entry.removeAttribute('aria-invalid');
      const net=before-total*10n**18n;
      const b=document.createElement('bdi');b.dir='ltr';b.translate=false;
      b.dataset.units=String(net);
      b.textContent=displayAmount(net<0n?-net:net,locale)+' tCAW';
      answer.append(ui.bind(document.createElement('span'),net<0n?'globe.short':'globe.remaining'),b);
    }catch{
      entry.setAttribute('aria-invalid','true');
      answer.append(ui.bind(document.createElement('span'),'globe.invalid'));
    }
  }
  entry.addEventListener('input',e=>{requiresEdit=false;if(!e.isComposing)compute();});
  entry.addEventListener('compositionend',compute);
  fees.addEventListener('change',compute);
  document.addEventListener('caw:language',compute);
  compute();
})();
