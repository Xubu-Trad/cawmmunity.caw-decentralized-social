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
    const wrap=el('label');
    wrap.append(window.cawLanguage.bind(el('span'),'theme.'+key));
    const select=el('select');
    select.dataset.veilChoice=key;
    for(const [value] of options){
      const keyName={type:'mono',full:'fullMotion'}[value] || value;
      select.add(window.cawLanguage.bind(new Option('',value),'theme.'+keyName));
    }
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
    note.hidden=!quiet;
    window.cawLanguage.bind(note,'theme.paused');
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

})();
// Lantern Green. The reader borrows existing elements, including their listeners.
// It neither clones a post tree nor sends requests. The Journal owns every write.
;(() => {
  'use strict';
  const html = document.documentElement;
  const ui = window.cawLanguage;
  const main = document.querySelector('#main');
  if (!ui || !main) return;
  const {bind, message, count} = ui;
  function node(tag, cls, key) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (key) bind(el,key);
    return el;
  }
  function button(cls, key) {
    const el = node('button',cls,key);
    el.type = 'button';
    return el;
  }
  function accessible(el, key) {
    el.dataset.access = key;
    el.setAttribute('aria-label', message(key));
    return el;
  }
  function opener(cls, key) {
    const el = button(cls,key);
    el.setAttribute('aria-haspopup','dialog');
    return el;
  }

  const controls = document.querySelector('.veil-controls');
  if (controls) {
    const label = node('label','lf-color'), select = node('select');
    label.append(node('span','','lf.panel'),select);
    select.id = 'lf-color';
    for (const [id,key] of [['green','lf.green'],['theme','lf.theme'],['custom','watch.panel']]) {
      const option = node('option','',key);
      option.value = id;
      select.append(option);
    }
    const pref = 'caw.lantern.appearance.1';
    try {
      const style=localStorage.getItem(pref);
      if (style==='theme' || style==='custom') select.value=style;
    } catch {}
    html.dataset.lantern = select.value;
    document.dispatchEvent(new CustomEvent('caw:panel-init'));
    select.addEventListener('change', () => document.dispatchEvent(new CustomEvent('caw:panel',{detail:select.value})));
    controls.querySelector('small')?.before(label);
    if (!label.isConnected) controls.append(label);
  }
  const changes = document.querySelector('#changes');
  if (changes) {
    const news = node('p','lf-news','lf.headline');
    (changes.querySelector('h2') || changes.firstElementChild)?.after(news);
  }

  // The guide shares the preference, dialog treatment and release note. Only the
  // Journal has a composer. Do not create another network or identity boundary.
  if (!document.querySelector('#caw-intro') || !window.HTMLDialogElement?.prototype.showModal) return;
  const post = 'article.note[data-note],article.reader-entry[data-entry]';
  const sheet = node('dialog','lf-surface');
  const top = node('div','lf-head'), captions = node('div','lf-captions');
  const eyebrow = node('div','lf-kicker'), heading = node('h2','lf-title');
  const close = accessible(button('lf-close'),'read.close');
  close.textContent = '×';
  close.autofocus = true;
  heading.id = 'lf-title';
  const view = node('div','lf-viewport'), content = node('div','lf-page');
  const note = node('p','lf-footnote');
  note.id = 'lf-note';
  const steps = accessible(node('div','lf-steps'),'read.loaded');
  steps.setAttribute('role','group');
  const prev = button('lf-previous','read.previous'), next = button('lf-next','read.next');
  const position = node('output','lf-position');
  position.setAttribute('aria-live','polite');
  steps.append(prev,position,next);
  captions.append(eyebrow,heading);
  top.append(captions,close);
  view.append(content,note);
  view.tabIndex = 0;
  view.setAttribute('role','region');
  view.setAttribute('aria-labelledby',heading.id);
  sheet.setAttribute('aria-labelledby',heading.id);
  sheet.setAttribute('aria-describedby',note.id);
  sheet.append(top,view,steps);
  // Register before the existing banner motion controller enumerates dialogs.
  document.body.append(sheet);

  let active = null;
  let pending = 0;
  const placeholders = [];
  function take(el, into = content) {
    const space = node('div','lf-space');
    const styles = getComputedStyle(el);
    space.setAttribute('aria-hidden','true');
    space.style.height = el.getBoundingClientRect().height + 'px';
    space.style.marginBlock = styles.marginBlockStart + ' ' + styles.marginBlockEnd;
    el.replaceWith(space);
    placeholders.push([el,space]);
    into.append(el);
  }
  function giveBack() {
    for (const [el,space] of placeholders.splice(0)) {
      el.removeAttribute('data-lf-tools');
      el.querySelector('.lf-detail')?.remove();
      el.querySelector('.lf-context')?.remove();
      el.removeAttribute('data-lf-current');
      if (space.isConnected) space.replaceWith(el);
    }
    content.replaceChildren();
  }
  function viewport() {
    if (!active || !window.visualViewport) return;
    const v = window.visualViewport;
    if (v.scale !== 1) return; // let the user pan and zoom
    sheet.style.setProperty('--lf-height',Math.min(window.innerHeight,v.height)+'px');
    sheet.style.setProperty('--lf-top',v.offsetTop+'px');
  }
  function resize() {
    if (!pending) pending = requestAnimationFrame(() => {
      pending = 0;
      viewport();
      if (active && sheet.contains(document.activeElement) &&
          document.activeElement.matches('textarea,input')) {
        document.activeElement.scrollIntoView({block:'nearest',behavior:'instant'});
      }
    });
  }
  function lock(enable) {
    html.toggleAttribute('data-lf-lock',enable);
    for (const name of ['resize','scroll'])
      window.visualViewport?.[enable?'addEventListener':'removeEventListener'](name,resize);
    if (enable) viewport();
    else {
      cancelAnimationFrame(pending);
      pending = 0;
      sheet.style.removeProperty('--lf-height');
      sheet.style.removeProperty('--lf-top');
    }
  }
  function place(session) {
    if (active || location.href !== session.url || !session.trigger.isConnected) return;
    session.trigger.focus({preventScroll:true});
    window.scrollTo({left:session.x,top:session.y,behavior:'instant'});
  }
  function dismiss(restore = true) {
    if(active)document.dispatchEvent(new Event('caw:desk-close'));
    if (!active) return;
    const last = active;
    active = null;
    if (sheet.open) sheet.close();
    last.closed?.();
    giveBack();
    if (!sheet.isConnected || sheet.parentNode !== document.body) document.body.append(sheet);
    lock(false);
    if (restore) place(last);
  }
  close.onclick = () => dismiss();
  sheet.addEventListener('cancel',event => { event.preventDefault(); dismiss(); });
  sheet.addEventListener('close',() => { if (!sheet.open) dismiss(); });
  window.addEventListener('hashchange',() => dismiss(false),true);
  // On a cached history visit the session guard hides the entire view and
  // revalidates the owner. Keep its focused editor intact under that mask.
  window.addEventListener('pagehide',event => { if (!event.persisted) dismiss(false); });
  // Touch browsers can scroll the underlying viewport through a fixed top
  // layer at its edges. Keep all movement inside a genuinely scrollable area.
  sheet.addEventListener('touchmove',event => {
    if (event.touches.length === 1 && !event.target.closest('.lf-viewport,textarea'))
      event.preventDefault();
  },{passive:false});

  function labels(upper,title,description) {
    bind(eyebrow,upper);
    bind(heading,title);
    bind(note,description);
  }
  function open(trigger,details) {
    if (active || !trigger.isConnected) return;
    const root = trigger.closest('.commons,.reader') || main;
    active = {trigger,root,x:scrollX,y:scrollY,url:location.href,rows:[],index:0,...details};
    sheet.dataset.kind = active.kind;
    steps.hidden = true;
    // Keep delegated post, photo and form controls inside the existing root.
    root.append(sheet);
    try {
      active.draw();
      lock(true);
      sheet.showModal();
      sheet.scrollTop = view.scrollTop = 0;
      close.focus({preventScroll:true});
    } catch (error) { dismiss(); throw error; }
  }
  function postDetails(row) {
    const head = row.querySelector('.reader-byline,.by');
    if (!head) return;
    if (row.hasAttribute('data-note')) {
      const lab = node('span','lf-context');
      lab.append('· ',node('span','',row.querySelector('.note-source a[href^="#journal/post/"]:first-child')?'lf.replyScope':'lf.publicLabel'));
      head.querySelector('a')?.after(lab);
    }
    const reveal = accessible(button('lf-detail'),'lf.actions');
    reveal.textContent = '•••';
    function toggle(on) {
      row.toggleAttribute('data-lf-tools',on);
      reveal.setAttribute('aria-expanded',String(on));
    }
    toggle(!!row.querySelector('details[open]'));
    reveal.onclick = () => toggle(!row.hasAttribute('data-lf-tools'));
    head.append(reveal);
  }
  function feedback() {
    const status = active.root.querySelector('.flock-message');
    if (status && !sheet.contains(status)) take(status,view);
  }
  function positionRow(index) {
    const {rows,kind} = active;
    if (!rows[index]) return;
    active.index = index;
    rows[index].dispatchEvent(new Event('caw:seen'));
    if (kind==='thread') {
      rows.forEach((row,i)=>row.toggleAttribute('data-lf-current',index===i));
      const top = rows[index].getBoundingClientRect().top - view.getBoundingClientRect().top;
      view.scrollTop += top - 16;
    } else {
      giveBack();
      const row = rows[index];
      take(row);
      postDetails(row);
      const sample = row.hasAttribute('data-entry');
      const inBoard = active.trigger.closest('#boards');
      const reply = row.querySelector('.note-source a[href^="#journal/post/"]:first-child,.reader-byline > span');
      labels(sample?'read.sample':inBoard?'nav.boards':'feed.title',
        reply?'lf.replyScope':inBoard?'feed.inBoard':'lf.feed',sample?'read.fiction':'lf.note');
      view.scrollTop = 0;
    }
    feedback();
    prev.disabled = !index;
    next.disabled = index === rows.length-1;
    steps.hidden = rows.length < 2;
    bind(position,'read.count',{index:count(index+1),total:count(rows.length)});
  }
  function step(offset) {
    if (!active || steps.hidden || !active.rows[active.index+offset]) return;
    positionRow(active.index+offset);
    if (document.activeElement?.disabled || document.activeElement===document.body)
      view.focus({preventScroll:true});
  }
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  sheet.addEventListener('keydown',event => {
    if (!active || steps.hidden || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !['ArrowLeft','ArrowRight'].includes(event.key) ||
        event.target.closest('input,textarea,select,details,[contenteditable]') ||
        !window.getSelection()?.isCollapsed) return;
    event.preventDefault();
    step((event.key==='ArrowRight'?1:-1)*(html.dir==='rtl'?-1:1));
  });
  function showPost(trigger,row) {
    const rows = [...row.parentElement.children].filter(el=>el.matches(post));
    const index = rows.indexOf(row);
    open(trigger,{kind:'post',rows,draw:()=>positionRow(index)});
  }
  function threadInfo(scope) {
    const sample = scope.querySelector('.reader-thread');
    if (sample) return {
      sample:true,
      bar:sample.querySelector('.reader-note'),
      rows:[...sample.querySelectorAll(':scope > article.reader-entry')]
    };
    const head = scope.querySelector('.live-grid > div > article.note');
    if (!head || location.hash!=='#journal/post/'+head.dataset.note) return;
    const parent = head.parentElement;
    const replies = [...parent.querySelectorAll(':scope > .notes > article.note')].filter(row=>
      row.querySelector('.note-source a')?.getAttribute('href')===location.hash);
    return {bar:parent.querySelector(':scope > .live-heading'),rows:[head,...replies]};
  }
  function showThread(trigger) {
    const info = threadInfo(trigger.closest('.reader'));
    if (!info || info.rows.length<2) return;
    const {rows,sample} = info;
    open(trigger,{kind:'thread',rows,draw() {
      labels(sample?'read.sample':'feed.title','feed.conversation',sample?'read.example':'read.discussion');
      rows.forEach(row=>{take(row);postDetails(row);});
      positionRow(0);
    }});
  }

  // Preview formatting produces inert DOM. It is outside translation, has no
  // submission handler and cannot create a notification or a reCAW.
  function draftPreview(input, dm) {
    const box = node('section','lf-proof');
    const caption = node('div','lf-kicker',dm?'lf.yourPreview':'lf.readDraft');
    const preview = node('article','lf-card lf-preview');
    const text = node('p','lf-body');
    text.dir = 'auto';
    text.translate = false;
    const back = button('lf-edit','lf.edit');
    box.hidden = true;
    const action = button('lf-review',dm?'lf.preview':'lf.previewText');
    action.setAttribute('aria-expanded','false');
    const sync = () => {
      action.disabled = !input.value.trim() || [...input.value].length>420;
      if (!box.hidden) {
        text.textContent = input.value;
        if(!dm)text.dispatchEvent(new CustomEvent('caw:format-preview',{detail:input,bubbles:true}));
        if (!input.value.trim()) hide();
      }
    };
    function hide() {
      box.hidden = true;
      text.textContent = '';
      preview.querySelector('.folio-links')?.remove();
      action.setAttribute('aria-expanded','false');
    }
    if (!dm) {
      const format = accessible(node('select','lf-format'),'lf.display');
      const title = node('div','lf-preview-heading');
      for (const [mode,key] of [['post','lf.publicLabel'],['share','feed.share'],['notification','lf.alert']]) {
        const o = node('option','',key);
        o.value = mode;
        format.append(o);
      }
      function showFormat() {
        preview.dataset.previewKind = format.value;
        bind(title,format.value==='share'?'lf.newShare':format.value==='notification'?'lf.alert':'lf.publicLabel');
      }
      showFormat();
      format.onchange = showFormat;
      preview.append(title);
      box.append(format);
    }
    preview.append(text);
    box.prepend(caption);
    box.append(preview,back);
    action.onclick = () => {
      if (!box.hidden) { hide(); return; }
      box.hidden = false;
      sync();
      action.setAttribute('aria-expanded','true');
      (box.querySelector('select') || back).focus({preventScroll:true});
      box.scrollIntoView({block:'nearest',behavior:'instant'});
    };
    back.onclick = () => {
      hide();
      input.focus({preventScroll:true});
      input.scrollIntoView({block:'nearest',behavior:'instant'});
    };
    input.addEventListener('input',sync);
    sync();
    return {box,action,sync};
  }

  // Preview drafts only live on this page, keyed by the public destination.
  // They have no recipient fields, account access, storage or delivery path.
  const localDrafts = new Map();
  document.addEventListener('caw:forget',()=>{dismiss(false);localDrafts.clear();});
  function sketch(trigger,dm) {
    const route = location.hash;
    const reply = route.startsWith('#journal/post/');
    const key = dm?'message':route;
    const inside = node('div','lf-sketch');
    const warning = node('p','lf-scope',dm?'lf.dmWarning':'lf.local');
    warning.id = 'lf-scope';
    const caption = node('label','lf-label',dm?'lf.dmInput':reply?'lf.respond':'lf.write');
    caption.htmlFor = 'lf-draft';
    const input = node('textarea','lf-input');
    input.id = caption.htmlFor;
    input.rows = dm?3:5;
    input.dir = 'auto';
    input.translate = input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('autocorrect','off');
    input.setAttribute('aria-describedby','lf-scope lf-limit');
    input.value = localDrafts.get(key) || '';
    const form = node('div','lf-card lf-draft');
    const row = node('div','lf-actions');
    const limit = node('span','lf-count');
    limit.id = 'lf-limit';
    const {box,action,sync} = draftPreview(input,dm);
    const clear = button('lf-clear','lf.clear');
    const ask = node('div','lf-confirm');
    ask.setAttribute('role','group');
    const cancel = button('lf-cancel','lf.cancel'), confirm = button('lf-confirm-clear','lf.clear');
    ask.append(node('span','','lf.clearAsk'),cancel,confirm);
    ask.hidden = true;
    clear.onclick = () => { ask.hidden = false; cancel.focus(); };
    cancel.onclick = () => { ask.hidden = true; clear.focus(); };
    confirm.onclick = () => {
      ask.hidden = true;
      input.value = '';
      sync();
      change();
      input.focus();
    };
    function change() {
      const size = [...input.value].length;
      if (!dm) trigger.toggleAttribute('data-kept',size>0);
      if (size) localDrafts.set(key,input.value);
      else localDrafts.delete(key);
      clear.disabled = size===0;
      ask.hidden = true;
      limit.textContent = count(size)+' / '+count(420);
      input.setAttribute('aria-invalid',String(size>420));
      if (size>420) limit.append(node('span','','lf.messageLimit'));
    }
    input.addEventListener('input',change);
    change();
    row.append(limit,clear,action);
    if (!dm) {
      const copy=button('lf-copy','watch.copy');
      copy.onclick=async()=>{
        if (!input.value) return input.focus();
        try {
          await navigator.clipboard.writeText(input.value);
          bind(copy,'watch.copied');
        } catch { input.focus();input.select(); }
      };
      input.addEventListener('input',()=>bind(copy,'watch.copy'));
      row.append(copy);
    }
    form.append(caption,input,row,ask,box);
    inside.append(warning);
    if (dm) {
      const example = node('article','lf-card lf-bubble');
      example.append(node('div','lf-kicker','lf.sample'),node('p','lf-body','lf.demo'));
      inside.append(example);
    } else if (trigger.closest('#boards') && trigger.closest('.commons')?.querySelector('#public-warning')) {
      inside.append(node('p','public-warning','post.warning'));
    }
    inside.append(form);
    if (!dm) {
      const enter=trigger.closest('.commons')?.querySelector('.lf-sign');
      if (enter) {
        const gate = enter.cloneNode(true);
        gate.open=false;
        inside.append(gate);
      }
    }
    open(trigger,{kind:dm?'message':'draft',draw() {
      labels(dm?'lf.preview':trigger.closest('#boards')?'nav.boards':'feed.title',
        dm?'lf.private':reply?'lf.reply':'lf.draft',dm?'lf.draftKept':'lf.previewTip');
      content.append(inside);
      if(!dm)input.dispatchEvent(new Event('caw:draft-tools',{bubbles:true}));
    }});
  }
  function previewMessage() {
    const dm = opener('lf-message','lf.previewLink');
    dm.onclick = () => sketch(dm,true);
    return dm;
  }
  function publicComposer(desk) {
    const input = desk.querySelector('#ink');
    const panel = desk.closest('.live-grid');
    const slot = panel?.querySelector('.compose-slot');
    if (!input || !slot || slot.querySelector('.lf-expand-desk')) return;
    const reply = !!desk.querySelector('[data-msg="post.reply"]');
    const expand = opener('lf-expand-desk launch-ink',reply?'lf.respond':'watch.create');
    slot.append(expand);
    const bar = node('div','lf-edit-bar');
    const {box,action} = draftPreview(input,false);
    const cancel = button('lf-return','lf.cancel');
    bar.append(action,cancel);
    desk.append(bar,box);
    desk.hidden=true;
    const flag=()=>{
      const filled=!!(input.value || desk.querySelector('.photo-draft'));
      expand.toggleAttribute('data-kept',filled);
      if(filled)expand.setAttribute('title',message('watch.saved'));
      else expand.removeAttribute('title');
    };
    input.addEventListener('input',flag);
    input.addEventListener('caw:media',flag);
    cancel.onclick=()=>dismiss();
    flag();
    expand.onclick = () => open(expand,{kind:'compose',draw() {
      labels(desk.closest('#boards')?'nav.boards':'feed.title',reply?'lf.respond':'lf.write','watch.saved');
      take(desk);
      desk.hidden=false;
      const status = active.root.querySelector('.flock-message');
      if (status) {
        delete status.dataset.msg;
        status.replaceChildren();
        take(status);
      }
      active.closed=()=>{desk.hidden=true;flag();};
    }});
  }
  function guestTools(guest) {
    if (guest.querySelector('.lf-sign')) return;
    const panel = guest.closest('.live-grid');
    if (!panel) return;
    const slot=panel.querySelector('.compose-slot');
    if (!slot || slot.querySelector('.lf-pen')) return;
    const reply = location.hash.startsWith('#journal/post/');
    if (!location.hash.startsWith('#journal/u/') && (!reply || panel.querySelector('.reading-column > article.note'))) {
      const draft = opener('lf-pen launch-ink',reply?'lf.reply':'lf.draft');
      draft.onclick = () => sketch(draft,false);
      slot.append(draft);
    }
    const signIn = guest.querySelector('a.primary[href^="/signin-with-chatgpt"]');
    if (signIn) {
      const details = node('details','lf-sign');
      const title = node('summary','','lf.signPrompt');
      const paragraph = guest.querySelector('p');
      details.append(title,paragraph,signIn);
      guest.append(details);
    }
  }
  function feedTools(scope) {
    const box=scope.querySelector('.about-messages');
    if(box && !box.childElementCount) box.append(previewMessage());
    const info=scope.querySelector('.about-journal');
    if (info && !info.hasAttribute('data-disclosure')) {
      info.setAttribute('data-disclosure','');
      info.addEventListener('toggle',()=>{info.dataset.open=String(info.open);});
    }
  }
  const breakpoint=matchMedia('(min-width:960px)');
  breakpoint.addEventListener?.('change',()=>{
    const info=main.querySelector('.reader:not([hidden]) .about-journal');
    if(info && !info.contains(document.activeElement)) info.open=breakpoint.matches;
  });
  function enhance(scope) {
    if (!scope || active) return;
    feedTools(scope);
    for (const row of scope.querySelectorAll(post)) {
      const head = row.querySelector('.reader-byline,.by');
      if (!head || head.querySelector('.veil-open')) continue;
      const trigger = opener('veil-open lf-open','lf.expand');
      trigger.onclick = event => {
        const selection = window.getSelection();
        if (event.detail && selection && !selection.isCollapsed && row.contains(selection.anchorNode)) return;
        showPost(trigger,row);
      };
      head.append(trigger);
    }
    for (const desk of scope.querySelectorAll('.writing-desk')) publicComposer(desk);
    for (const guest of scope.querySelectorAll('.guest')) guestTools(guest);
    const thread = threadInfo(scope);
    if (thread?.bar && thread.rows.length>1 && !thread.bar.querySelector('.lf-thread')) {
      const trigger = opener('lf-thread','read.thread');
      trigger.onclick = () => showThread(trigger);
      thread.bar.append(trigger);
    }
  }
  function update() { enhance(main.querySelector('.reader:not([hidden])')); }
  update();
  const added = post+',.guest,.writing-desk,.reader-thread,.notes';
  new MutationObserver(records => {
    if (active && (!sheet.isConnected || !active.root.isConnected)) dismiss(false);
    if (!active && records.some(record=>[...record.addedNodes].some(el=>
        el.nodeType===1 && (el.matches(added)||el.querySelector(added))))) update();
  }).observe(main,{childList:true,subtree:true});

  // Keep the same focused post across the Journal's normal response refresh.
  // A removed item or a new route never gets replaced with an unrelated post.
  document.addEventListener('caw:before-list',event => {
    if (!active || active.root !== event.target) return;
    const {trigger,root,x,y,url,kind,index,rows} = active;
    const current = rows[index]?.dataset.note;
    const expanded = new Set(rows.filter(el=>el.hasAttribute('data-lf-tools')).map(el=>el.dataset.note));
    const lastRead = view.scrollTop;
    const original = trigger.closest('[data-note]')?.dataset.note;
    dismiss(false);
    event.detail.after = () => {
      if (!root.isConnected || location.href!==url) return;
      update();
      if (kind==='post' || kind==='thread') {
        const find = id => [...root.querySelectorAll('article.note[data-note]')].find(el=>el.dataset.note===id);
        const row = find(current);
        const open = kind==='thread'?root.querySelector('.lf-thread'):row?.querySelector('.lf-open');
        if (row && open) {
          open.click();
          if (active) {
            active.x = x; active.y = y;
            if (kind==='post') active.trigger = find(original)?.querySelector('.lf-open') || active.trigger;
            if (kind==='thread') positionRow(active.rows.indexOf(row));
            for (const item of content.querySelectorAll('article.note')) {
              if (expanded.has(item.dataset.note) && !item.hasAttribute('data-lf-tools'))
                item.querySelector('.lf-detail')?.click();
            }
            view.scrollTop = lastRead;
          }
          return;
        }
      }
      const field = root.querySelector('.lf-expand-desk,[data-act=refresh]');
      if (field) place({trigger:field,x,y,url});
    };
  });
})();
