'use strict';

// The web Journal has no token, wallet or relay permissions.
(() => {
  const {message: say, label: L, bind, count} = window.cawLanguage;
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  // Compiled from the same normalization functions as the Worker.
  const clips=journalMedia();
  const deskTools=journalDesk({say,bind,clips,preparePhoto,photoBytes:journalPhoto});
  const drafts = new Map();
  const readHere = new Set(); // tab memory only, no public browsing history on disk
  const reading=document.getElementById('reading-mode');
  if (reading) {
    function apply(value) {
      reading.value=['light','dark'].includes(value) ? value : 'art';
      if (reading.value==='art') delete document.documentElement.dataset.reading;
      else document.documentElement.dataset.reading=reading.value;
    }
    try { apply(localStorage.getItem('caw.reading')); } catch {}
    reading.onchange=()=>{
      apply(reading.value);
      try { localStorage.setItem('caw.reading',reading.value); } catch {}
    };
  }
  async function downloadProfile(id) {
    const parts=[];
    let after=0;
    for (;;) {
      const {note,...info}=await api('',{action:'export',id,after});
      if (!after) parts.push(JSON.stringify({format:'caw-journal-v1',...info},null,2).slice(0,-1),',"posts":[\n');
      if (!note) break;
      if (!Number.isSafeInteger(note.id) || note.id<=after) throw Error('Incomplete export. Try again.');
      parts.push(after?',\n':'',JSON.stringify(note,null,2));
      after=note.id;
    }
    parts.push('\n]}');
    const a=document.createElement('a');
    a.download='caw-journal.json';
    a.href=URL.createObjectURL(new Blob(parts,{type:'application/json'}));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function issue(text) {
    if(text==='Invalid media.' || text==='Media budget exceeded.' || text==='Audio limit.')return 'watch.invalidMedia';
    return window.cawErrors.get(text) || 'error.unknown';
  }
  function attr(kind, key, args) {
    return 'data-' + kind + '="' + key + '" data-values="' + escape(JSON.stringify(args)) + '"';
  }
  // Explicit visitor choice is tab-local. It is not a login. Dispatch owns the
  // account and the native redirects. Store no bearer, provider ID or profile
  // data. A public author number is used only to reject a changed identity.
  const intentKey='caw.journal.choice.1', endKey='caw.journal.forget.1';
  const html=document.documentElement;
  let scope='public', generation=0, checkId=0, paused=false;
  let pending=new AbortController(), localEnd='', channel;
  const cache = (key, value, store='sessionStorage') => {
    try {
      const area=window[store];
      if (value===undefined) return area.getItem(key);
      if (value===null) area.removeItem(key);
      else area.setItem(key,value);
      return true;
    } catch { return null; }
  };
  const lastEnd = () => cache(endKey,undefined,'localStorage') || '';
  function writeChoice(view) {
    scope=view;
    localEnd=lastEnd();
    return cache(intentKey, scope==='public'?null:JSON.stringify({view,end:localEnd}));
  }
  {
    const url=new URL(location.href);
    const returning=url.searchParams.get('journal-entry')==='1';
    if (returning) {
      url.searchParams.delete('journal-entry');
      history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    }
    let choice;
    try { choice=JSON.parse(cache(intentKey)); } catch {}
    localEnd=lastEnd();
    if (choice && choice.end===localEnd) {
      if (returning && Number.isSafeInteger(choice.at) && Date.now()>=choice.at &&
          Date.now()-choice.at<600000 && choice.to===url.hash) scope='enter';
      else if (typeof choice.view==='string' && /^(0|[1-9]\d{0,15})$/.test(choice.view)) scope=choice.view;
    }
    if (scope==='enter'||scope==='public') cache(intentKey,null);
  }
  let prompt;
  function mask(on) {
    if (prompt?.open) prompt.close();
    prompt?.remove();
    paused=on;
    html.toggleAttribute('data-caw-check',on);
    for (const el of document.querySelectorAll('.commons')) el.inert=on;
  }
  function leave({announce=false,redraw=true}={}) {
    generation++;
    checkId++;
    pending.abort();
    pending=new AbortController();
    if (announce) {
      const change=crypto.randomUUID();
      cache(endKey,change,'localStorage');
      channel?.postMessage(change);
    }
    writeChoice('public');
    readHere.clear();
    document.dispatchEvent(new Event('caw:forget'));
    drafts.clear();
    for (const form of document.querySelectorAll('.commons')) form.replaceChildren();
    mask(false);
    if (redraw && document.querySelector('.commons')) {
      // Replace all delegated listeners as well as their captured state.
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }
  const changeKey='caw.journal.recheck';
  function changed() {
    if (scope==='0') leave();
    else if (scope!=='public' && scope!=='enter') {
      suspend();
      if (!document.hidden) resume();
    }
  }
  try {
    channel=new BroadcastChannel(endKey);
    channel.onmessage=event=>{
      if (event.data===changeKey) changed();
      else if (event.data!==localEnd) leave();
    };
  } catch {}
  window.addEventListener('storage',event=>{
    if (event.key===changeKey) changed();
    if ((event.key===endKey || event.key===null) && lastEnd()!==localEnd) leave();
  });
  function destination() {
    const target=new URL(location.href);
    target.searchParams.set('journal-entry','1');
    return encodeURIComponent(target.pathname+target.search+target.hash);
  }
  document.addEventListener('click',event=>{
    const a=event.target.closest('a');
    if (!a || a.origin!==location.origin || event.defaultPrevented) return;
    if (a.pathname==='/signout-with-chatgpt') {
      leave({announce:true,redraw:false});
      // Do not queue another feed request during the host redirect. If it
      // stalls or is cancelled, offer a manual return in the public scope.
      for (const slot of document.querySelectorAll('.commons')) {
        const back=document.createElement('button');
        back.type='button';
        back.className='guest-return';
        back.textContent=say('feed.refresh');
        back.addEventListener('click',()=>location.reload());
        slot.append(back);
      }
    } else if (a.pathname==='/signin-with-chatgpt' && event.isTrusted &&
        !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.altKey) {
      a.setAttribute('href','/signin-with-chatgpt?return_to='+destination());
      if (!cache(intentKey,JSON.stringify({at:Date.now(),to:location.hash,end:lastEnd()}))) {
        event.preventDefault();
        window.alert(say('feed.offline'));
      }
    }
  },true);
  async function api(params,data,checking=false) {
    const version=generation;
    const view=scope;
    if (view!=='public' && lastEnd()!==localEnd) {
      leave();
      throw Error('Sign in first.');
    }
    if (data && (paused || view==='public'||view==='enter')) throw Error('Sign in first.');
    const tag=crypto.randomUUID();
    const headers={'X-CAW-View':view,'X-CAW-Request':tag};
    if (data) headers['Content-Type']='application/json';
    const timeout=new AbortController();
    const timer=setTimeout(()=>timeout.abort(),checking?9000:30000);
    const revoked=pending.signal;
    const cancel=()=>timeout.abort();
    revoked.addEventListener('abort',cancel,{once:true});
    try {
      const res=await fetch('/api/flock?'+params,{
        method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers,
        credentials:view==='public'?'omit':'same-origin',mode:'same-origin',
        cache:'no-store',redirect:'error',referrer:location.origin+'/',referrerPolicy:'strict-origin',signal:timeout.signal
      });
      const result=await res.json();
      if (version!==generation || revoked.aborted) throw Error('Sign in first.');
      if (res.status===401 || res.headers.get('X-CAW-Reset') ||
          res.headers.get('X-CAW-Request')!==tag || lastEnd()!==localEnd) {
        if (scope!=='public') leave();
        throw Error('Sign in first.');
      }
      if (!res.ok) throw Error(result.error || 'The shared Journal is unavailable.');
      if (!data) {
        const actor=checking?result.viewer:(result.me?.id??0);
        if (!Number.isSafeInteger(actor) || actor<0 || (view==='public'?
            (result.signedIn!==false || actor!==0 || result.me!=null):
            (result.signedIn!==true || (view!=='enter' && String(actor)!==view)))) {
          if (scope!=='public') leave();
          throw Error('Refresh your profile first.');
        }
        if (view==='enter' && scope==='enter') {
          writeChoice(String(actor));
          if (!cache(changeKey,crypto.randomUUID(),'localStorage')) channel?.postMessage(changeKey);
        }
      } else if (data.action==='profile' && result.ok) {
        if (!Number.isSafeInteger(result.viewer) || result.viewer<1 ||
            (view!=='0' && String(result.viewer)!==view)) {
          leave();
          throw Error('Refresh your profile first.');
        }
        writeChoice(String(result.viewer));
      }
      return result;
    } finally {
      clearTimeout(timer);
      revoked.removeEventListener('abort',cancel);
    }
  }
  function suspend() {
    checkId++;
    if (scope!=='public') mask(true);
  }
  async function resume() {
    if (document.hidden) return;
    if (lastEnd()!==localEnd) return leave();
    if (scope==='public'||scope==='enter') return mask(false);
    const id=++checkId;
    mask(true);
    try {
      await api('presence=1',undefined,true);
      if (id===checkId && !document.hidden) mask(false);
    } catch {
      if (id!==checkId) return;
      // A dropped connection must never redisplay the last user, nor throw
      // their unsent draft away before we can check the hosted identity.
      prompt=document.createElement('dialog');
      prompt.oncancel=e=>{e.preventDefault();resume();};
      prompt.className='session-retry';
      prompt.setAttribute('role','alert');
      const retry=document.createElement('button');
      retry.textContent=say('feed.refresh');
      retry.onclick=resume;
      const end=document.createElement('a');
      end.href='/signout-with-chatgpt?return_to=%2F';
      end.target='_top';
      end.textContent=say('feed.signOut');
      prompt.append(say('feed.offline'),retry,end);
      document.body.append(prompt);
      prompt.showModal();
    }
  }
  window.addEventListener('pagehide',suspend);
  window.addEventListener('online',()=>{ if (paused) resume(); });
  window.addEventListener('pageshow',e=>{ if (e.persisted) resume(); });
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
  window.addEventListener('focus',()=>{ if (!document.hidden && !paused && scope!=='public' && scope!=='enter') resume(); });
  setInterval(async()=>{
    if (document.hidden || paused || scope==='public'||scope==='enter' || !document.querySelector('.commons')) return;
    try { await api('presence=1',undefined,true); }
    catch { if (scope!=='public') resume(); }
  },60000);

  // Decode locally and re-encode a square thumbnail. No EXIF metadata or original file is sent.
  async function thumbnail(file) {
    if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5*1024*1024)
      throw Error('Choose a PNG, JPG or WebP up to 5 MB.');
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const g = canvas.getContext('2d');
    const side = Math.min(image.width,image.height);
    g.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,192,192);
    image.close();
    return canvas.toDataURL('image/jpeg',.81).split(',')[1];
  }

  // Preserve the full composition. Re-encoding in the browser keeps the source
  // file, filename and camera metadata out of the shared Journal.
  async function preparePhoto(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10*1024*1024)
      throw Error('Choose a JPG, PNG or WebP up to 10 MB.');
    const image = await createImageBitmap(file).catch(()=>null);
    if (!image) throw Error('Could not read this image. Try another JPG, PNG or WebP.');
    try {
      const canvas = document.createElement('canvas');
      const g = canvas.getContext('2d',{alpha:false});
      const longest = Math.max(image.width,image.height);
      for (let edge=Math.min(1800,longest); edge>0; edge=Math.floor(edge*.78)) {
        canvas.width = Math.max(1,Math.round(image.width*edge/longest));
        canvas.height = Math.max(1,Math.round(image.height*edge/longest));
        g.imageSmoothingQuality = 'high';
        g.fillStyle = '#101219';
        g.fillRect(0,0,canvas.width,canvas.height);
        g.drawImage(image,0,0,canvas.width,canvas.height);
        for (const quality of [.92,.84,.76]) {
          const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
          if (!blob || blob.type!=='image/jpeg') throw Error('This browser could not prepare the image.');
          if (blob.size>224*1024) continue;
          const url = await new Promise((resolve,reject)=>{
            const reader = new FileReader();
            reader.onload = ()=>resolve(reader.result);
            reader.onerror = ()=>reject(Error('The image could not be opened.'));
            reader.readAsDataURL(blob);
          });
          return {data:url.split(',')[1],alt:''};
        }
      }
      throw Error('Choose a smaller image.');
    } finally { image.close(); }
  }
  function gallery(post) {
    if (!post.photos?.length) return '';
    const images=post.photos.map((alt,index)=>({alt,index,kind:post.media?.[index]?.kind})).filter(item=>!item.kind||item.kind==='jpg');
    if(!images.length)return '';
    return '<div class="note-photos" data-photos="'+images.length+'">'+images.map(({alt,index:slot},i)=>{
      const index=i+1;
      const info=attr('access','photo.open',{index,total:images.length,alt:alt?' · '+alt:''});
      const description=alt?'alt="'+escape(alt)+'"':attr('description','photo.item',{index,name:post.name});
      return `<button type="button" data-act="enlarge" ${info}><img loading="lazy" decoding="async"
        src="/api/photo/${post.id}/${slot}" translate="no" ${description}></button>`;
    }).join('')+'</div>';
  }
  function enlarge(button) {
    const images = [...button.parentElement.querySelectorAll('img')];
    let index = images.indexOf(button.querySelector('img'));
    const viewer = document.createElement('dialog');
    viewer.className = 'photo-viewer';
    viewer.dataset.access='photo.viewer';
    viewer.innerHTML = `<div><span aria-live="polite"></span><button type="button" autofocus data-msg="read.close"></button></div>
      <img alt=""><p dir="auto" translate="no"></p><div><button type="button" data-msg="read.previous"></button>
      <button type="button" data-msg="read.next"></button></div>`;
    const [close,back,next] = viewer.querySelectorAll('button');
    const photo = viewer.querySelector('img');
    function show(offset) {
      index=(index+offset+images.length)%images.length;
      const active=images[index];
      photo.src=active.src;
      photo.alt=active.alt;
      bind(viewer.querySelector('span'),'photo.position',{index:index+1,total:images.length});
      viewer.querySelector('p').textContent=active.alt;
    }
    close.onclick=()=>viewer.close();
    viewer.onclose=()=>viewer.remove();
    if (images.length===1) viewer.lastElementChild.hidden=true;
    back.onclick=()=>show(-1);
    next.onclick=()=>show(1);
    viewer.onkeydown=event=>{
      if (event.key==='ArrowLeft') show(-1);
      if (event.key==='ArrowRight') show(1);
    };
    button.closest('.commons').append(viewer);
    show(0);
    viewer.showModal();
  }
  const avatar = p => p?.picture
    ? '<img class="portrait" alt="" src="/api/portrait/' + (p.author || p.id) + '?v=' + p.revision + '">'
    : '<span class="portrait" aria-hidden="true">' + escape(p?.name[0] || '✧') + '</span>';
  function openJournal(root, path, board, topics) {
    const [,view,detail] = path.split('/');
    if (view==='general' && !board) board='general';
    const edit = !board && view === 'profile';
    const params = new URLSearchParams();
    if (board) params.set('board',board);
    else if (view === 'u') params.set('profile',detail);
    else if (view === 'post') params.set('post',detail);
    else if (view === 'following' || view === 'threads') params.set(view,'1');

    const activeGeneration=generation;
    const current=()=>generation===activeGeneration && root.isConnected;
    const ticket = () => crypto.randomUUID();
    let state, busy = false, preparing = false, portrait = null, imageTask = 0;
    const draftKey = () => state.me.id+'/'+path;
    function draft() {
      const key = draftKey();
      if (!drafts.has(key)) drafts.set(key,{body:'',photos:[],ticket:ticket()});
      return drafts.get(key);
    }
    const returnTo = destination();
    const signIn = `<a class="primary" target="_top" href="/signin-with-chatgpt?return_to=${returnTo}" data-msg="feed.signIn"></a>`;
    const buttons = [['journal','feed.today'],['journal/general','nav.general'],['journal/following','feed.following'],
      ['journal/threads','feed.threads'],['journal/profile','feed.profile'],['journal/samples','feed.samples']];
    const tabs = () => '<nav class="reader-tabs" data-access="nav.journal">' + buttons.filter(([id])=>state?.signedIn || !['journal/profile','journal/following'].includes(id)).map(([id,key]) =>
      `<a href="#${id}" ${path===id?'aria-current="page"':''} data-msg="${key}"></a>`).join('')+'</nav>';
    const label = id => id==='general' ? 'nav.general' :
      id!=='feed' && topics.some(row=>row[1]===id) ? 'board.'+id : 'nav.journal';
    function action(kind,id,text,pressed) {
      return '<button type="button" data-act="'+kind+'" data-key="'+id+'" '+
        (pressed == null ? '' : 'aria-pressed="'+!!pressed+'"')+'>'+text+'</button>';
    }
    function follow(person,id) {
      return !state.me || state.me.id===id ? '' : action('follow',id,L(person.followed?'feed.followed':'feed.follow'),person.followed);
    }
    const mediaByID=new Map();
    function note(p) {
      if (p.media?.some(Boolean))mediaByID.set(String(p.id),p);
      if (p.removed) return '<p data-msg="feed.removed"></p>';
      const link = '#journal/post/'+p.id, user = '#journal/u/'+p.name;
      const room=p.board==='feed'?'#journal':p.board==='general'?'#journal/general':'#boards/'+p.board;
      return `<article class="note" data-new data-note="${p.id}" data-answers="${p.replies}" ${p.parent?'data-parent="'+p.parent+'"':''}>
        <div class="by"><a href="${user}" translate="no">${avatar(p)} <bdi>@${escape(p.name)}</bdi></a>
          <time data-when="${Number(p.stamp)}" datetime="${new Date(p.stamp).toISOString()}"></time>
          <button type="button" class="ink-seen" data-access="watch.mark" title="${escape(say('watch.mark'))}">
          <span class="ink-fresh" data-msg="watch.new"></span><span class="ink-known" data-msg="watch.seen"></span></button>
          ${follow(p,p.author)}</div>
        <div class="note-source">${p.parent ? '<a href="#journal/post/'+p.parent+'">'+L('feed.older')+' <bdi>#'+p.parent+'</bdi></a>' : ''}
          <a href="${room}" data-msg="${label(p.board)}"></a><a class="folio-number" href="${link}" dir="ltr">#${p.id}</a></div>
        ${p.body ? '<p class="note-copy" dir="auto" translate="no">'+escape(p.body)+'</p>' : ''}
        ${gallery(p)}
        <div class="note-actions">
          <a href="${link}" class="reply-link">${L('feed.reply')} <bdi>${count(p.replies)}</bdi></a>
          ${state.me ? action('like',p.id,'♡ '+L('feed.like')+' · '+count(p.likes),p.liked)+action('recaw',p.id,'↻ '+L('feed.share')+' · '+count(p.shares),p.shared)
            : '<span class="ink-numbers"><span>'+L('feed.like')+' '+count(p.likes)+'</span><span>'+L('feed.share')+' '+count(p.shares)+'</span></span>'}
          ${state.me?.id===p.author ? action('remove',p.id,L('feed.remove')) : ''}
        </div>
      </article>`;
    }
    function profileEditor() {
      const p = state.me;
      if (!state.signedIn) return guest();
      return `<section class="profile-editor">
        <h2>${p ? '@'+escape(p.name) : L('profile.choose')}</h2>
        <p class="reader-note" data-msg="profile.notice"></p>
        <div class="portrait-row"><div id="portrait-preview">${avatar(p)}</div>
          <label>${L('profile.picture')}<input type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" data-act="clear" data-msg="profile.clear"></button></div>
        <label>${L('profile.name')}<input id="pen-name" translate="no" data-hint="profile.hint" maxlength="24" autocomplete="off" autocapitalize="none" value="${escape(p?.name || '')}" ${p?'readonly':''}></label>
        <label>${L('profile.bio')}<textarea id="bio" autocomplete="off" translate="no" maxlength="160" rows="2">${escape(p?.about||'')}</textarea></label>
        <div class="note-actions"><button class="primary" data-act="profile">${L(p?'profile.save':'profile.create')}</button>
        ${p?'<a href="#journal/u/'+p.name+'" data-msg="profile.view"></a>':''}
        <a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a></div>
        <p><a href="#privacy" data-msg="feed.data"></a></p>
        ${p ? `<button data-act="export" data-msg="profile.export"></button>
          <details class="exit"><summary data-msg="profile.delete"></summary>
          <p data-msg="profile.loss"></p>
          <label>${L('profile.type',{name:p.name})}<input id="confirm-name" translate="no" autocomplete="off" autocapitalize="none"></label>
          <button data-act="erase" data-msg="profile.erase"></button></details>` : ''}</section>`;
    }
    function guest() {
      const disclosure = state.signedIn ? L('feed.new') :
        `${L('feed.intro')} ${L('feed.provider')} <a href="#privacy" data-msg="feed.data"></a>`;
      return `<div class="guest"><p>${disclosure}</p>${state.signedIn?'<a href="#journal/profile" class="primary" data-msg="profile.create"></a>':signIn}</div>`;
    }
    function composer() {
      const whispers = (state.focus?.board || board) === 'messages';
      const notice = whispers ? '<p class="public-warning" id="public-warning" data-msg="post.warning"></p>' : '';
      if (!state.me) return notice + guest();
      if (view==='post' && !board && (!state.focus || state.focus.removed)) return '';
      const value = draft().body;
      const verb = state.focus ? 'post.reply' : 'post.publish';
      return `${notice}<div class="writing-desk">
        ${whispers ? '<p class="public-warning" id="desk-warning" data-msg="post.warning"></p>' : ''}
        <label for="ink">${avatar(state.me)} @${escape(state.me.name)} <small>${state.focus?L('post.to',{name:state.focus.name}):L('post.write')+' · '+L(label(board||'feed'))}</small></label>
        <textarea rows="3" id="ink" autocomplete="off" translate="no" aria-describedby="${whispers ? 'desk-warning ' : ''}photo-help" data-hint="post.prompt" dir="auto">${escape(value)}</textarea>
        <div id="attached-photos"></div>
        <input type="file" id="photo-files" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/ogg,audio/webm,audio/flac,video/mp4,.mp3,.wav,.m4a,.gif,.mp4">
        <div class="note-actions"><button type="button" data-act="attach" aria-describedby="photo-help">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65">
          <rect x="2" y="3" width="20" height="18" rx="3"/><circle cx="8" cy="9" r="2"/>
          <path d="m3 18 5-4 3 2 5-6 6 7"/></svg> <span data-msg="watch.attach"></span></button><span id="count">${[...value].length} / 420</span>
        <button type="button" class="primary" data-act="publish" data-msg="${verb}"></button></div>
        <small id="photo-help" data-msg="watch.media"></small>
        <div class="folio-budget"><meter min="0" max="917504" value="0" aria-labelledby="photo-help"></meter><bdi dir="ltr"></bdi></div>
        <details class="folio-format"><summary data-msg="watch.formats"></summary>
          <div><p data-msg="watch.limits"></p><p data-msg="watch.embedding"></p><code dir="ltr">ipfs://…#gif · #mp4 · #wav · #jpg</code></div>
        </details>
        <small class="image-status" role="status"></small></div>`;
    }
    function syncComposer() {
      if (!current()) return;
      const send=root.querySelector('[data-act=publish]');
      if (!send) return;
      const {body,photos}=draft(), count=[...body].length;
      root.querySelector('#count').textContent=count+' / 420';
      send.disabled=busy || preparing || count>420 || (!body.trim() && !photos.length);
      root.querySelector('[data-act=attach]').disabled=busy || preparing || photos.length>=4;
    }
    function previews() {
      const tray=root.querySelector('#attached-photos');
      if (!tray) return;
      const {photos}=draft();
      const used=photos.reduce((s,e)=>s+e.label.bytes,0);
      tray.innerHTML=photos.map((photo,i)=>
        `<div class="photo-draft">${photo.kind==='jpg'?'<img src="data:image/jpeg;base64,'+photo.data+'" '+attr('description','photo.preview',{index:i+1})+'>':'<div data-clip></div>'}
          <label><span><span data-msg="watch.caption"></span> <bdi>${i+1}</bdi></span><input data-caption="${i}" translate="no" maxlength="240" value="${escape(photo.alt)}"
           data-hint="photo.optional"></label><button type="button" data-act="detach" data-key="${i}"
           aria-label="${escape(say('watch.detach')+' '+(i+1))}">×</button></div>`).join('');
      photos.forEach((photo,i)=>{
        const box=tray.children[i].querySelector('[data-clip]');
        if(box)box.replaceChildren(deskTools.player(photo.label,photo));
      });
      const budget=root.querySelector('.folio-budget');
      budget.querySelector('meter').value=used;
      budget.querySelector('bdi').textContent=deskTools.size(used)+' / 896 KiB';
      syncComposer();
      root.querySelector('#ink')?.dispatchEvent(new Event('caw:media'));
    }
    async function addPhotos(event) {
      const files = [...event.target.files];
      event.target.value='';
      if (!files.length || preparing || busy) return;
      const item=draft();
      const status=root.querySelector('.image-status');
      if (files.length+item.photos.length>4) {
        bind(status,'watch.invalidMedia');
        return;
      }
      preparing=true;
      syncComposer();
      try {
        const ready=[];
        for (const file of files) {
          bind(status,'watch.preparing');
          ready.push(await deskTools.attachment(file));
          if (!current()) return;
        }
        if ([...item.photos,...ready].reduce((s,x)=>s+x.label.bytes,0)>clips.budget)
          throw Error('Media budget exceeded.');
        item.photos.push(...ready);
        item.ticket=ticket();
        bind(status,'watch.ready');
        previews();
      } catch(error) { bind(status,issue(error.message)); }
      finally { preparing=false; syncComposer(); }
    }
    function render() {
      mediaByID.clear();
      if (edit) {
        const h=root.closest('.reader')?.querySelector('.reader-banner h1');
        if (h) {h.replaceChildren(bind(document.createElement('span'),state.signedIn?'profile.title':'feed.signIn'));window.cawLanguage.title();}
      }
      const {me,posts,author,focus} = state;
      const person = params.has('profile');
      const card = !person ? '' : !author ? '<p data-msg="error.unavailable"></p>' :
        `<div class="person"><div class="by">${avatar(author)}<h2 translate="no">@${escape(author.name)}</h2>
        ${me?.id===author.id ? '<a href="#journal/profile" data-msg="profile.edit"></a>' : follow(author,author.id)}</div>
        <p dir="auto" translate="no">${escape(author.about)}</p><small>${L('profile.summary',{followers:count(author.followers),following:count(author.following)})}</small></div>`;
      const center = params.has('post') ? (focus ? note(focus) : '<p data-msg="error.post"></p>') : card;
      const empty = params.has('following') ? 'feed.noFollowing' : params.has('threads') ? 'feed.noThreads' :
        focus ? 'feed.noReplies' : person ? 'feed.noPosts' : 'feed.first';
      const hasTarget=!params.has('post') || (focus && !focus.removed);
      const canWrite=hasTarget && !person;
      const actionBar=me?'<div class="session-member"><a href="#journal/u/'+me.name+'" translate="no">@'+escape(me.name)+'</a>'+
        (board?'<a href="#journal/profile" data-msg="feed.profile"></a>':'')+
        '<a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a></div>':'';
      const help=board && board!=='general' && topics.some(([_,slug])=>slug===board)
        ? '<p class="about-topic" data-msg="about.'+board+'"></p>' : '';
      const aside=`<details class="reader-aside about-journal">
        <summary data-msg="${board?'feed.room':'feed.about'}"></summary>
        <div class="about-body">${help}<p data-msg="feed.notice"></p>
          ${me?'<a href="#journal/u/'+me.name+'" data-msg="feed.mine"></a>':''}
          <a href="#boards" data-msg="feed.boardLink"></a>
          <a href="#journal/thread" data-msg="feed.example"></a>
          <a href="#privacy" data-msg="feed.data"></a>
          <div class="about-messages"></div>
        </div></details>`;
      const list = `<div class="live-grid">${aside}<div class="reading-column">
        ${board?'<a class="return-to-boards" href="#boards" data-msg="feed.boardLink"></a>':tabs()}
        ${actionBar}
        ${center}
        <div class="live-heading">
          <h2 data-msg="${focus?'feed.replies':board?'feed.inBoard':view==='following'?'feed.following':view==='threads'?'feed.threads':'feed.posts'}"></h2>
          <button type="button" data-act="refresh" data-msg="feed.refresh"></button>
          <div class="compose-slot"></div>
        </div>
        ${canWrite ? composer() : !me ? guest() : ''}
        <div class="notes${focus?' conversation':''}">${posts.map(note).join('') || '<p class="reader-note" data-msg="'+empty+'"></p>'}</div>
        ${state.more?'<button data-act="older" data-msg="feed.more"></button>':''}</div></div>`;
      const about = root.querySelector('.about-journal');
      const keepOpen=about ? about.open : matchMedia('(min-width: 960px)').matches;
      root.innerHTML = '<p class="flock-message" role="status"></p>' + (edit?tabs()+profileEditor():list);
      const description=root.querySelector('.about-journal');
      if(description) description.open=keepOpen;
      for (const row of root.querySelectorAll('.note[data-note]')) {
        const marker=row.querySelector('.ink-seen');
        const key=row.dataset.note+'/'+row.dataset.answers;
        const seen=()=> {
          if (!readHere.has(key)) {
            if (readHere.size>=600) readHere.delete(readHere.values().next().value);
            readHere.add(key);
          }
          row.removeAttribute('data-new');
          marker.setAttribute('aria-label',say('watch.seen'));
          marker.dataset.access='watch.seen';
          marker.title=say('watch.seen');
          marker.setAttribute('aria-disabled','true');
        };
        const source=row.querySelector('.note-copy');
        if (source) {
          const whole=source.textContent;
          deskTools.rich(source,whole);
          if ([...whole].length>=218 || whole.split('\n').length>=7) {
            const more=bind(document.createElement('button'),'watch.show');
            more.className='ink-more';
            more.type='button';
            more.setAttribute('aria-expanded','false');
            source.classList.add('ink-fold');
            more.onclick=()=>{
              const folded=source.classList.toggle('ink-fold');
              more.setAttribute('aria-expanded',String(!folded));
              bind(more,folded?'watch.show':'watch.hide');
              if (folded && row.getBoundingClientRect().top<0) row.scrollIntoView({block:'start'});
              seen();
            };
            source.after(more);
          }
        }
        const record=mediaByID.get(row.dataset.note);
        if(record){
          const files=deskTools.trayPhotos(record);
          if(files)row.querySelector('.note-actions').before(files);
        }
        if(me&&canWrite){
          const quote=bind(document.createElement('button'),'watch.quote');
          quote.type='button';quote.dataset.act='quote';
          row.querySelector('.note-actions .reply-link').after(quote);
        }
        if (readHere.has(key) || String(focus?.id)===row.dataset.note) seen();
        marker.addEventListener('click',seen);
        row.addEventListener('caw:seen',seen);
        row.querySelector('.reply-link').addEventListener('click',seen);
      }
      const pen=root.querySelector('#ink');
      if(pen)deskTools.toolbar(pen);
      previews();
      root.querySelector('#photo-files')?.addEventListener('change',addPhotos);
      if (edit) root.querySelector('#portrait-file')?.addEventListener('change',async event=>{
        const file = event.target.files[0];
        if (!file) return;
        const n = ++imageTask;
        const save = root.querySelector('[data-act=profile]');
        save.disabled = true;
        try {
          const thumb = await thumbnail(file);
          if (n!==imageTask || !current()) return;
          portrait = thumb;
          const img = new Image();
          img.src = 'data:image/jpeg;base64,'+portrait;
          img.dataset.description='profile.preview';
          img.className = 'portrait';
          root.querySelector('#portrait-preview').replaceChildren(img);
          message('profile.ready');
        } catch { message('error.choose'); }
        finally { save.disabled = false; }
      });
    }
    function message(text) {
      const target = root.querySelector('.flock-message');
      if (target) bind(target,text);
    }
    async function load(older = false) {
      const search = new URLSearchParams(params);
      if (older) search.set('before',state.posts.at(-1).id);
      const result = await api(search);
      if (!current()) return;
      if (older) result.posts = state.posts.concat(result.posts);
      state = result;
      const exchange={};
      root.dispatchEvent(new CustomEvent('caw:before-list',{bubbles:true,detail:exchange}));
      render();
      exchange.after?.();
    }
    root.addEventListener('input',event=>{
      if (!current() || paused) return;
      if (event.target.id==='ink') draft().body=event.target.value;
      else if (event.target.hasAttribute('data-caption')) draft().photos[event.target.dataset.caption].alt=event.target.value;
      else return;
      draft().ticket=ticket();
      syncComposer();
    });
    root.addEventListener('click',async event=>{
      const button = event.target.closest('button[data-act]');
      if (!current() || paused || !button || busy || preparing) return;
      const action = button.dataset.act;
      if (action==='enlarge') return enlarge(button);
      if (action==='quote'){
        const article=button.closest('article.note');
        button.closest('dialog')?.querySelector('.lf-close')?.click();
        root.querySelector('.lf-expand-desk')?.click();
        deskTools.cite(root.querySelector('#ink'),article);
        return;
      }
      if (action==='attach') return root.querySelector('#photo-files').click();
      if (action==='detach') {
        const item=draft();
        item.photos.splice(Number(button.dataset.key),1);
        item.ticket=ticket();
        const status = root.querySelector('.image-status');
        delete status.dataset.msg;
        status.textContent='';
        previews();
        root.querySelector('[data-act=attach]').focus();
        return;
      }
      if (action === 'clear') {
        imageTask++;
        portrait='';
        root.querySelector('#portrait-preview').innerHTML = avatar(null);
        root.querySelector('#portrait-file').value = '';
        return;
      }
      let data;
      if (action==='erase') {
        const typed=root.querySelector('#confirm-name').value;
        if (typed!==state.me.name) return message('error.confirm');
        if (!confirm(say('profile.confirm',{name:typed}))) return;
        data={action,id:state.me.id,confirm:typed};
      } else if (action==='export') {
        busy=button.disabled=true;
        try { message('profile.preparing'); await downloadProfile(state.me.id); message('profile.download'); }
        catch(error) { message(issue(error.message)); }
        finally { busy=button.disabled=false; }
        return;
      } else if (action === 'profile') {
        data = {action,name:root.querySelector('#pen-name').value.trim().toLowerCase(),about:root.querySelector('#bio').value,portrait};
      } else if (action === 'publish') {
        const {body,photos,ticket}=draft();
        if ((!body.trim() && !photos.length) || [...body].length>420) return message('error.message');
        data = {action,body,photos:photos.map(({kind,data,alt})=>({kind,data,alt})),board:state.focus?.board || board || 'feed',parent:state.focus?.id || null,ticket};
      } else if (action !== 'older' && action !== 'refresh') {
        if (action === 'remove' && !confirm(say('feed.confirmRemove'))) return;
        data = {action,id:Number(button.dataset.key),on:button.getAttribute('aria-pressed')!=='true'};
      }
      busy=true;
      button.disabled=true;
      syncComposer();
      const fields=root.querySelectorAll('#ink,[data-caption]');
      if (action==='publish') for (const field of fields) field.readOnly=true;
      try {
        if (data) await api(params,data);
        if (!current()) return;
        if (action==='erase') {
          writeChoice('0');
          drafts.clear();
          portrait=null;
          imageTask++;
          await load();
          message('profile.deleted');
          return;
        }
        if (action==='publish' && drafts.get(draftKey())?.ticket===data.ticket) {
          drafts.delete(draftKey());
          root.querySelector('#ink').value='';
          previews();
        }
        if (!current()) return;
        if (action==='profile') { location.hash='journal/u/'+data.name; return; }
        if (action==='publish' && (params.has('threads') || params.has('following'))) {
          location.hash='journal';
          return;
        }
        await load(action==='older');
        if (action==='publish') message('post.sent');
      } catch(error) { message(issue(error.message)); }
      finally {
        button.disabled=false;
        busy=false;
        for (const field of fields) field.readOnly=false;
        syncComposer();
      }
    });
    root.innerHTML=tabs()+'<p role="status" data-msg="feed.loading"></p>';
    load().catch(()=>{
      if (!current()) return;
      if (scope==='enter') { leave(); return; }
      root.innerHTML= tabs()+`<p class="reader-note" role="alert">${L('feed.offline')}
        <a href="https://cawmmunity.tech/#journal" data-msg="feed.public"></a> ·
        <a href="#journal/samples" data-msg="feed.example"></a></p>`;
    });
  }
  window.openJournal = openJournal;
})();
