// Local presentation only. No wallet, provider, account, media or network requests.
(() => {
  'use strict';
  const root=document.documentElement;
  const wallet=document.body.dataset.cawSurface==='wallet';
  const picker=document.querySelector('.theme-picker');
  const controls=document.querySelector('[data-caw-preferences]') || document.createElement('div');
  if(!controls.isConnected){
    if(!picker)return;
    picker.querySelector('#preset-heading').before(controls);
  }
  controls.classList.add('veil-controls');
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function choice(label,key,options){
    const wrap=el('label',label);
    const select=el('select');
    select.dataset.veilChoice=key;
    for(const [value,title] of options)select.add(new Option(title,value));
    try{
      const value=localStorage.getItem('caw.veil.'+key);
      if(options.some(([v])=>v===value))select.value=value;
    }catch{}
    wrap.append(select);
    controls.append(wrap);
    return select;
  }
  function remember(select){
    try{localStorage.setItem('caw.veil.'+select.dataset.veilChoice,select.value);}catch{}
  }
  const motion=choice('Motion','motion',[['auto','Adaptive'],['full','Full'],['subtle','Subtle'],['off','Off']]);
  const type=choice('Reading font','type',[['original','Original'],['book','Book'],['sans','Humanist'],['type','Typewriter']]);
  const note=el('small');
  note.setAttribute('role','status');
  controls.append(note);
  const narrow=matchMedia('(max-width:720px)');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const backdrop=el('div',null,'veil-haze');
  backdrop.setAttribute('aria-hidden','true');
  document.body.prepend(backdrop);
  let timer,asleep=false;
  function refresh(){
    const quiet=root.hasAttribute('data-reading') || reduced.matches;
    const level=motion.value==='auto'?(narrow.matches||wallet?'subtle':'full'):motion.value;
    const paused=quiet || level==='off' || asleep || document.hidden;
    root.dataset.veil=paused?'off':level;
    root.dataset.veilType=type.value;
    note.textContent=quiet?'Motion is off for your device or reading setting.':'';
    if(!wallet && root.hasAttribute('data-motion-paused')!==paused){
      root.toggleAttribute('data-motion-paused',paused);
      // Let the original banner loop stop and start through its normal lifecycle.
      document.dispatchEvent(new CustomEvent('caw:theme'));
    }
  }
  function wake(){
    clearTimeout(timer);
    if(asleep){asleep=false;refresh();}
    if(!document.hidden)timer=setTimeout(()=>{asleep=true;refresh();},60000);
  }
  motion.onchange=()=>{remember(motion);wake();refresh();};
  type.onchange=()=>{remember(type);refresh();};
  for(const query of [narrow,reduced])query.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',()=>{wake();refresh();});
  for(const event of ['pointerdown','keydown','scroll','focusin'])
    document.addEventListener(event,wake,{passive:true,capture:true});
  new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-reading']});
  document.addEventListener('click',event=>{
    if(!wallet && event.target.closest('.motion-toggle')){
      motion.value=root.hasAttribute('data-motion-paused')?'off':'auto';
      motion.onchange();
    }
  });
  refresh();
  wake();

  const main=document.getElementById('main');
  if(wallet || !main || !document.querySelector('#caw-intro'))return;
  const reader=el('dialog',null,'veil-reader');
  reader.setAttribute('aria-labelledby','veil-author');
  const label=el('small'),title=el('h2'),body=el('p'),status=el('p',null,'veil-status');
  title.id='veil-author';
  title.dir=body.dir='auto';
  const close=el('button','Close');
  close.type='button';
  close.autofocus=true;
  const bar=el('div',null,'veil-bar');
  bar.append(label,close);
  reader.append(bar,title,body,status);
  document.body.append(reader);
  let trigger;
  close.onclick=()=>reader.close();
  reader.onclose=()=>{
    if(trigger?.isConnected)trigger.focus({preventScroll:true});
    trigger=undefined;
    body.textContent=title.textContent='';
  };
  window.addEventListener('hashchange',()=>reader.close());
  function inspect(button){
    const entry=button.closest('article');
    const hosted=entry.matches('[data-note]');
    const author=entry.querySelector('.reader-byline a, .by a');
    const post=entry.querySelector(':scope > p[dir=auto]');
    if(!author || !post)return;
    trigger=button;
    label.textContent=hosted?'Hosted Journal':'Journal sample';
    title.textContent=author.textContent.trim();
    body.textContent=post.textContent;
    status.textContent=hosted?'Public website post. This author is a site profile. No NFT ownership or payment was checked.':
      'Reading sample only. No live transaction or ownership verification.';
    reader.showModal();
    reader.scrollTop=0;
  }
  function enhance(article){
    if(article.querySelector('.veil-open'))return;
    const byline=article.querySelector('.reader-byline,.by');
    const post=article.querySelector(':scope > p[dir=auto]');
    if(!byline || !post || article.dataset.entry==='receiver-limit' && article.querySelector('.reader-open'))return;
    const button=el('button','Focus text','veil-open');
    button.type='button';
    button.setAttribute('aria-haspopup','dialog');
    button.onclick=()=>inspect(button);
    byline.append(button);
  }
  const articles='article.reader-entry[data-entry],article.note[data-note]';
  main.querySelectorAll(articles).forEach(enhance);
  new MutationObserver(records=>{
    if(trigger && !trigger.isConnected)reader.close();
    for(const record of records)for(const node of record.addedNodes){
      if(node.nodeType!==1)continue;
      if(node.matches(articles))enhance(node);
      else node.querySelectorAll(articles).forEach(enhance);
    }
  }).observe(main,{subtree:true,childList:true});
})();
