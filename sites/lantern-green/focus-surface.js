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
    for (const id of ['green','theme']) {
      const option = node('option','','lf.'+id);
      option.value = id;
      select.append(option);
    }
    const pref = 'caw.lantern.appearance.1';
    try { if (localStorage.getItem(pref)==='theme') select.value = 'theme'; } catch {}
    html.dataset.lantern = select.value;
    select.addEventListener('change', () => {
      html.dataset.lantern = select.value==='theme'?'theme':'green';
      try { localStorage.setItem(pref,html.dataset.lantern); } catch {}
    });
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
    if (!active) return;
    const last = active;
    active = null;
    if (sheet.open) sheet.close();
    giveBack();
    if (!sheet.isConnected || sheet.parentNode !== document.body) document.body.append(sheet);
    lock(false);
    if (restore) place(last);
  }
  close.onclick = () => dismiss();
  sheet.addEventListener('cancel',event => { event.preventDefault(); dismiss(); });
  sheet.addEventListener('close',() => { if (!sheet.open) dismiss(); });
  window.addEventListener('hashchange',() => dismiss(false),true);
  window.addEventListener('pagehide',() => dismiss(false));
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
      lab.append('· ',node('span','',row.querySelector('.note-source a + a')?'lf.replyScope':'lf.publicLabel'));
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
      const reply = row.querySelector('.note-source a + a,.reader-byline > span');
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

  // A preview is always text. It is outside the translation feature, has no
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
        if (!input.value.trim()) hide();
      }
    };
    function hide() {
      box.hidden = true;
      text.textContent = '';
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
    open(trigger,{kind:dm?'message':'draft',draw() {
      labels(dm?'lf.preview':trigger.closest('#boards')?'nav.boards':'feed.title',
        dm?'lf.private':reply?'lf.reply':'lf.draft',dm?'lf.draftKept':'lf.previewTip');
      content.append(inside);
    }});
  }
  function previewMessage() {
    const dm = opener('lf-message','lf.previewLink');
    dm.onclick = () => sketch(dm,true);
    return dm;
  }
  function publicComposer(desk) {
    const input = desk.querySelector('#ink');
    if (!input || desk.querySelector('.lf-expand-desk')) return;
    const expand = opener('lf-expand-desk','lf.focusDesk');
    const bar = node('div','lf-edit-bar');
    const reply = !!desk.querySelector('[data-msg="post.reply"]');
    const {box,action} = draftPreview(input,false);
    const line = node('div','lf-desk-caption');
    const label = desk.querySelector('label[for=ink]');
    label.before(line);
    line.append(label,expand);
    bar.append(action,previewMessage());
    desk.append(bar,box);
    expand.onclick = () => open(expand,{kind:'compose',draw() {
      labels(desk.closest('#boards')?'nav.boards':'feed.title',reply?'lf.respond':'lf.write',
        'lf.keep');
      take(desk);
      const status = active.root.querySelector('.flock-message');
      if (status) take(status);
    }});
  }
  function guestTools(guest) {
    if (guest.querySelector('.lf-actions')) return;
    const panel = guest.closest('.live-grid');
    if (!panel) return;
    const reply = location.hash.startsWith('#journal/post/');
    const actions = node('div','lf-actions');
    const draft = opener('lf-pen',reply?'lf.reply':'lf.draft');
    draft.onclick = () => sketch(draft,false);
    actions.append(draft,previewMessage());
    const signIn = guest.querySelector('a.primary[href^="/signin-with-chatgpt"]');
    if (signIn) {
      // Keep the original sign-in destination and the complete disclosure
      // together. Opening this disclosure never initiates sign-in.
      const details = node('details','lf-sign');
      const title = node('summary','','lf.signPrompt');
      const paragraph = guest.querySelector('p');
      details.append(title,paragraph,signIn);
      guest.append(actions,details);
    } else guest.append(actions);
  }
  function enhance(scope) {
    if (!scope || active) return;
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
