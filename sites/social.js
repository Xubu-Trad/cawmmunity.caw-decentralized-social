'use strict';

// The web Journal has no token, wallet or relay permissions.
(() => {
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const drafts = new Map();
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
  const date = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  async function api(params, data) {
    const response = await fetch('/api/flock?' + params, data ? {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    } : {cache:'no-store'});
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'The shared Journal is unavailable.');
    return result;
  }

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
    return '<div class="note-photos" data-photos="'+post.photos.length+'">'+post.photos.map((alt,i)=>
      '<button type="button" data-act="enlarge" aria-label="Open image '+(i+1)+' of '+post.photos.length+
      (alt?' · '+escape(alt):'')+'"><img loading="lazy" decoding="async" src="/api/photo/'+post.id+'/'+i+
      '" alt="'+escape(alt||'Image '+(i+1)+' by @'+post.name)+'"></button>').join('')+'</div>';
  }
  function enlarge(button) {
    const images = [...button.parentElement.querySelectorAll('img')];
    let index = images.indexOf(button.querySelector('img'));
    const viewer = document.createElement('dialog');
    viewer.className = 'photo-viewer';
    viewer.setAttribute('aria-label','Post images');
    viewer.innerHTML = '<div><span aria-live="polite"></span><button type="button" autofocus>Close</button></div>'+
      '<img alt=""><p dir="auto"></p><div><button type="button">← Previous</button><button type="button">Next →</button></div>';
    const [close,back,next] = viewer.querySelectorAll('button');
    const photo = viewer.querySelector('img');
    function show(offset) {
      index=(index+offset+images.length)%images.length;
      const active=images[index];
      photo.src=active.src;
      photo.alt=active.alt;
      viewer.querySelector('span').textContent='Image '+(index+1)+' of '+images.length;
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

    const ticket = () => crypto.randomUUID();
    let state, busy = false, preparing = false, portrait = null, imageTask = 0;
    const draftKey = () => state.me.id+'/'+path;
    function draft() {
      const key = draftKey();
      if (!drafts.has(key)) drafts.set(key,{body:'',photos:[],ticket:ticket()});
      return drafts.get(key);
    }
    const returnTo = encodeURIComponent(location.pathname + location.search + location.hash);
    const signIn = '<a class="primary" target="_top" href="/signin-with-chatgpt?return_to=' + returnTo + '">Sign in with ChatGPT</a>';
    const buttons = [['journal','Latest'],['journal/general','General discussion'],['journal/following','Following'],['journal/threads','Threads'],['journal/profile','My profile'],['journal/samples','Samples']];
    const tabs = '<nav class="reader-tabs" aria-label="Journal">' + buttons.map(([id,name]) =>
      '<a href="#'+id+'" '+(path===id?'aria-current="page"':'')+'>'+name+'</a>').join('')+'</nav>';
    const label = id => id==='general' ? 'General discussion' : topics.find(row=>row[1]===id)?.[2] || 'Journal';
    function action(kind,id,text,pressed) {
      return '<button type="button" data-act="'+kind+'" data-key="'+id+'" '+
        (pressed == null ? '' : 'aria-pressed="'+!!pressed+'"')+'>'+text+'</button>';
    }
    function follow(person,id) {
      return !state.me || state.me.id===id ? '' : action('follow',id,person.followed?'Following':'Follow',person.followed);
    }
    function note(p) {
      if (p.removed) return '<p>This post was removed by its author.</p>';
      const link = '#journal/post/'+p.id, user = '#journal/u/'+p.name;
      return `<article class="note" data-note="${p.id}">
        <div class="by"><a href="${user}">${avatar(p)} @${escape(p.name)}</a>
          <time>${escape(date.format(new Date(p.stamp)))}</time>${follow(p,p.author)}</div>
        <div class="note-source">${p.parent ? '<a href="#journal/post/'+p.parent+'">↳ Parent post</a> · ' : ''}
        <a href="${p.board==='feed'?'#journal':p.board==='general'?'#journal/general':'#boards/'+p.board}">${escape(label(p.board))}</a></div>
        ${p.body ? '<p dir="auto">'+escape(p.body)+'</p>' : ''}
        ${gallery(p)}
        <div class="note-actions">
          <a href="${link}">Reply · ${p.replies}</a>
          ${state.me ? action('like',p.id,'♡ Like · '+p.likes,p.liked)+action('recaw',p.id,'↻ reCAW · '+p.shares,p.shared)
            : '<span>♡ '+p.likes+' &nbsp; ↻ '+p.shares+'</span>'}
          ${state.me?.id===p.author ? action('remove',p.id,'Remove') : ''}
        </div>
      </article>`;
    }
    function profileEditor() {
      const p = state.me;
      if (!state.signedIn) return guest();
      return `<section class="profile-editor">
        <h2>${p ? '@'+escape(p.name) : 'Choose your name'}</h2>
        <p class="reader-note">Your picture, name and bio are public. This website profile is separate from a username NFT.</p>
        <div class="portrait-row"><div id="portrait-preview">${avatar(p)}</div>
          <label>Profile picture<input type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" data-act="clear">Remove picture</button></div>
        <label>Username<input id="pen-name" placeholder="2–24 lowercase letters or digits" maxlength="24" autocomplete="off" autocapitalize="none" value="${escape(p?.name || '')}" ${p?'readonly':''}></label>
        <label>Bio<textarea id="bio" maxlength="160" rows="2">${escape(p?.about||'')}</textarea></label>
        <div class="note-actions"><button class="primary" data-act="profile">${p?'Save profile':'Create profile'}</button>
        ${p?'<a href="#journal/u/'+p.name+'">View profile</a>':''}
        <a target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out</a></div>
        <p><a href="#privacy">What we keep and how to leave</a></p>
        ${p ? `<button data-act="export">Download my data (JSON)</button>
          <details class="exit"><summary>Delete my website profile</summary>
          <p>This permanently clears your profile, sign-in link, posts, images, reactions and follows from the active Journal. Your name becomes available. Other people’s replies and copies can remain. This does not sign you out or change your ChatGPT account.</p>
          <label>Type ${escape(p.name)} to confirm<input id="confirm-name" autocomplete="off" autocapitalize="none"></label>
          <button data-act="erase">Delete permanently</button></details>` : ''}</section>`;
    }
    function guest() {
      return '<div class="guest"><p>'+(state.signedIn?'Pick a public name before your first post.':'Read freely. Sign in only to post or reply. Posts are public. Your website name is separate from an NFT username. ChatGPT may share your name and email. We link your profile to a hashed ID. <a href="#privacy">Privacy, export &amp; deletion</a>')+'</p>'+
        (state.signedIn?'<a href="#journal/profile" class="primary">Create profile</a>':signIn)+'</div>';
    }
    function composer() {
      const whispers = (state.focus?.board || board) === 'messages';
      const notice = whispers ? '<p class="public-warning" id="public-warning"><strong>This board is public.</strong> Anyone can read posts and replies here. Encrypted messages are available in the local app.</p>' : '';
      if (!state.me) return notice + guest();
      if (view==='post' && !board && (!state.focus || state.focus.removed)) return '';
      const value = draft().body;
      const verb = state.focus ? 'Reply' : 'Post';
      return `<div class="writing-desk">
        <label for="ink">${avatar(state.me)} @${escape(state.me.name)} <small>${state.focus?'Reply to @'+escape(state.focus.name):'Write in '+escape(label(board||'feed'))}</small></label>
        ${notice}
        <textarea rows="3" id="ink" ${whispers ? 'aria-describedby="public-warning"' : ''} placeholder="What’s on your mind?" dir="auto">${escape(value)}</textarea>
        <div id="attached-photos"></div>
        <input type="file" id="photo-files" hidden multiple accept="image/jpeg,image/png,image/webp">
        <div class="note-actions"><button type="button" data-act="attach" aria-describedby="photo-help">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.65">
          <rect x="2" y="3" width="20" height="18" rx="3"/><circle cx="8" cy="9" r="2"/>
          <path d="m3 18 5-4 3 2 5-6 6 7"/></svg> Add images</button><span id="count">${[...value].length} / 420</span>
        <button type="button" class="primary" data-act="publish">${verb}</button></div>
        <small id="photo-help">Public · No CAW fee · Up to 4 images, 10 MB each</small>
        <small class="image-status" role="status"></small></div>`;
    }
    function syncComposer() {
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
      tray.innerHTML=draft().photos.map((photo,i)=>
        '<div class="photo-draft"><img src="data:image/jpeg;base64,'+photo.data+'" alt="Preview '+(i+1)+'">'+
        '<label>Image '+(i+1)+' description<input data-caption="'+i+'" maxlength="240" value="'+escape(photo.alt)+
        '" placeholder="Optional alt text"></label><button type="button" data-act="detach" data-key="'+i+
        '" aria-label="Remove image '+(i+1)+'">×</button></div>').join('');
      syncComposer();
    }
    async function addPhotos(event) {
      const files = [...event.target.files];
      event.target.value='';
      if (!files.length || preparing || busy) return;
      const item=draft();
      const status=root.querySelector('.image-status');
      if (files.length+item.photos.length>4) {
        status.textContent='Choose up to four images in total.';
        return;
      }
      preparing=true;
      syncComposer();
      try {
        const ready=[];
        for (const file of files) {
          status.textContent='Preparing image '+(ready.length+1)+' of '+files.length+'…';
          ready.push(await preparePhoto(file));
          if (!root.isConnected) return;
        }
        item.photos.push(...ready);
        item.ticket=ticket();
        status.textContent='Images ready. Add descriptions for screen readers.';
        previews();
      } catch(error) { status.textContent=error.message; }
      finally { preparing=false; syncComposer(); }
    }
    function render() {
      const {me,posts,author,focus} = state;
      const person = params.has('profile');
      const card = !person ? '' : !author ? '<p>Profile not found.</p>' :
        `<div class="person"><div class="by">${avatar(author)}<h2>@${escape(author.name)}</h2>
        ${me?.id===author.id ? '<a href="#journal/profile">Edit profile</a>' : follow(author,author.id)}</div>
        <p>${escape(author.about)}</p><small>${author.followers} followers · ${author.following} following · Posts and reCAWs</small></div>`;
      const center = params.has('post') ? (focus ? note(focus) : '<p>Post unavailable.</p>') : card;
      const empty = params.has('following') ? 'Follow a name from the Journal to see their posts here.' :
        params.has('threads') ? 'Conversations appear here after the first reply.' :
        focus ? 'No replies yet.' : person ? 'No posts yet.' : 'Be the first to write here.';
      const list = `<div class="live-grid"><div>${center}${!person ? composer() : ''}
        <div class="live-heading"><h2>${focus?'Replies':board?'Board posts':view==='following'?'Following':view==='threads'?'Threads':'Latest posts'}</h2>
        <button data-act="refresh">Refresh</button></div>
        <div class="notes">${posts.map(note).join('') || '<p class="reader-note">'+empty+'</p>'}</div>
        ${state.more?'<button data-act="older">Load older posts</button>':''}</div>
        <aside class="reader-aside"><h2>${board?'In this room':'The flock'}</h2>
          <p>Posts and pictures are public. This is the free website alpha. NFT actions and private messages run in the local app.</p>
          ${me?'<a href="#journal/u/'+me.name+'">My posts &amp; reCAWs</a>':''}
          <a href="#boards">Browse 29 boards →</a>
          <a href="#journal/thread">Sample conversation →</a>
        </aside></div>`;
      root.innerHTML = (board?'':tabs) + '<p class="flock-message" role="status"></p>' + (edit?profileEditor():list);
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
          if (n!==imageTask) return;
          portrait = thumb;
          const img = new Image();
          img.src = 'data:image/jpeg;base64,'+portrait;
          img.alt = 'New portrait preview';
          img.className = 'portrait';
          root.querySelector('#portrait-preview').replaceChildren(img);
          message('Save your profile to publish this picture.');
        } catch { message('Choose a valid PNG, JPG or WebP up to 5 MB.'); }
        finally { save.disabled = false; }
      });
    }
    function message(text) {
      const target = root.querySelector('.flock-message');
      if (target) target.textContent = text;
    }
    async function load(older = false) {
      const search = new URLSearchParams(params);
      if (older) search.set('before',state.posts.at(-1).id);
      const result = await api(search);
      if (!root.isConnected) return;
      if (older) result.posts = state.posts.concat(result.posts);
      state = result;
      render();
    }
    root.addEventListener('input',event=>{
      if (event.target.id==='ink') draft().body=event.target.value;
      else if (event.target.hasAttribute('data-caption')) draft().photos[event.target.dataset.caption].alt=event.target.value;
      else return;
      draft().ticket=ticket();
      syncComposer();
    });
    root.addEventListener('click',async event=>{
      const button = event.target.closest('button[data-act]');
      if (!button || busy || preparing) return;
      const action = button.dataset.act;
      if (action==='enlarge') return enlarge(button);
      if (action==='attach') return root.querySelector('#photo-files').click();
      if (action==='detach') {
        const item=draft();
        item.photos.splice(Number(button.dataset.key),1);
        item.ticket=ticket();
        root.querySelector('.image-status').textContent='';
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
        if (typed!==state.me.name) return message('Type your website name exactly as shown.');
        if (!confirm('Permanently delete @'+typed+' and all your website posts?')) return;
        data={action,id:state.me.id,confirm:typed};
      } else if (action==='export') {
        busy=button.disabled=true;
        try { message('Preparing your download…'); await downloadProfile(state.me.id); message('Download requested. Check the file before deleting.'); }
        catch(error) { message(error.message); }
        finally { busy=button.disabled=false; }
        return;
      } else if (action === 'profile') {
        data = {action,name:root.querySelector('#pen-name').value.trim().toLowerCase(),about:root.querySelector('#bio').value,portrait};
      } else if (action === 'publish') {
        const {body,photos,ticket}=draft();
        if ((!body.trim() && !photos.length) || [...body].length>420) return message('Add an image or write up to 420 characters.');
        data = {action,body,photos,board:state.focus?.board || board || 'feed',parent:state.focus?.id || null,ticket};
      } else if (action !== 'older' && action !== 'refresh') {
        if (action === 'remove' && !confirm('Remove this post from the public website?')) return;
        data = {action,id:Number(button.dataset.key),on:button.getAttribute('aria-pressed')!=='true'};
      }
      busy=true;
      button.disabled=true;
      syncComposer();
      const fields=root.querySelectorAll('#ink,[data-caption]');
      if (action==='publish') for (const field of fields) field.readOnly=true;
      try {
        if (data) await api(params,data);
        if (action==='erase') {
          drafts.clear();
          portrait=null;
          imageTask++;
          await load();
          message('Website profile removed. You can now sign out.');
          return;
        }
        if (action==='publish' && drafts.get(draftKey())?.ticket===data.ticket) {
          drafts.delete(draftKey());
          root.querySelector('#ink').value='';
          previews();
        }
        if (!root.isConnected) return;
        if (action==='profile') { location.hash='journal/u/'+data.name; return; }
        if (action==='publish' && (params.has('threads') || params.has('following'))) {
          location.hash='journal';
          return;
        }
        await load(action==='older');
        if (action==='publish') message('Published to the website.');
      } catch(error) { message(error.message); }
      finally {
        button.disabled=false;
        busy=false;
        for (const field of fields) field.readOnly=false;
        syncComposer();
      }
    });
    root.innerHTML=tabs+'<p role="status">Opening the Journal…</p>';
    load().catch(()=>{
      root.innerHTML=tabs+'<p class="reader-note">The shared feed is unavailable here. <a href="https://cawmmunity.tech/#journal">Visit the public site</a> or <a href="#journal/samples">open the offline samples</a>.</p>';
    });
  }
  window.openJournal = openJournal;
})();
