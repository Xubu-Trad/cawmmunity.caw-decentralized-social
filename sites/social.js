'use strict';

// The web Journal has no token, wallet or relay permissions. Content is plain text.
(() => {
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const drafts = new Map();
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
  const avatar = p => p?.picture
    ? '<img class="portrait" alt="" src="/api/portrait/' + (p.author || p.id) + '?v=' + p.revision + '">'
    : '<span class="portrait" aria-hidden="true">' + escape(p?.name[0] || '✧') + '</span>';
  function openJournal(root, path, board, topics) {
    const [,view,detail] = path.split('/');
    const edit = !board && view === 'profile';
    const params = new URLSearchParams();
    if (board) params.set('board',board);
    else if (view === 'u') params.set('profile',detail);
    else if (view === 'post') params.set('post',detail);
    else if (view === 'following' || view === 'threads') params.set(view,'1');

    const host = root.closest('.reader');
    const ticket = () => crypto.randomUUID();
    let state, busy = false, portrait = null, imageTask = 0;
    const returnTo = encodeURIComponent(location.pathname + location.search + location.hash);
    const signIn = '<a class="primary" target="_top" href="/signin-with-chatgpt?return_to=' + returnTo + '">Sign in with ChatGPT</a>';
    const buttons = [['journal','Latest'],['journal/following','Following'],['journal/threads','Threads'],['journal/profile','My profile'],['journal/samples','Samples']];
    const tabs = '<nav class="reader-tabs" aria-label="Journal">' + buttons.map(([id,name]) =>
      '<a href="#'+id+'" '+(path===id?'aria-current="page"':'')+'>'+name+'</a>').join('')+'</nav>';
    const label = id => topics.find(row=>row[1]===id)?.[2] || 'Journal';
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
        <a href="${p.board==='feed'?'#journal':'#boards/'+p.board}">${escape(label(p.board))}</a></div>
        <p dir="auto">${escape(p.body)}</p>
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
        <a target="_top" href="/signout-with-chatgpt?return_to=%2F">Sign out</a></div></section>`;
    }
    function guest() {
      return '<div class="guest"><p>'+(state.signedIn?'Pick a public name before your first post.':'Join the conversation. Your email stays private.')+'</p>'+
        (state.signedIn?'<a href="#journal/profile" class="primary">Create profile</a>':signIn)+'</div>';
    }
    function composer() {
      if (!state.me) return guest();
      if (view==='post' && !board && (!state.focus || state.focus.removed)) return '';
      const value = drafts.get(path)?.body || '';
      const verb = state.focus ? 'Reply' : 'Post';
      return `<div class="writing-desk">
        <label for="ink">${avatar(state.me)} @${escape(state.me.name)} <small>${state.focus?'Reply to @'+escape(state.focus.name):'Write in '+escape(label(board||'feed'))}</small></label>
        ${board==='messages' ? '<p>This is a public board about Whispers. Keep private messages in the encrypted local app.</p>' : ''}
        <textarea rows="3" id="ink" placeholder="What’s on your mind?" dir="auto">${escape(value)}</textarea>
        <div class="note-actions"><small>Public · No CAW fee</small><span id="count">${[...value].length} / 420</span>
        <button type="button" class="primary" data-act="publish">${verb}</button></div></div>`;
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
      if (event.target.id !== 'ink') return;
      const body = event.target.value;
      drafts.set(path,{body,ticket:ticket()});
      const count = [...body].length;
      root.querySelector('#count').textContent = count + ' / 420';
      root.querySelector('[data-act=publish]').disabled = count>420;
    });
    root.addEventListener('click',async event=>{
      const button = event.target.closest('button[data-act]');
      if (!button || busy) return;
      const action = button.dataset.act;
      if (action === 'clear') {
        imageTask++;
        portrait='';
        root.querySelector('#portrait-preview').innerHTML = avatar(null);
        root.querySelector('#portrait-file').value = '';
        return;
      }
      let data;
      if (action === 'profile') {
        data = {action,name:root.querySelector('#pen-name').value.trim().toLowerCase(),about:root.querySelector('#bio').value,portrait};
      } else if (action === 'publish') {
        const body = root.querySelector('#ink').value;
        if (!body.trim() || [...body].length > 420) return message('Write between 1 and 420 characters.');
        data = {action,body,board:state.focus?.board || board || 'feed',parent:state.focus?.id || null,ticket:drafts.get(path)?.ticket || ticket()};
      } else if (action !== 'older' && action !== 'refresh') {
        if (action === 'remove' && !confirm('Remove this post from the public website?')) return;
        data = {action,id:Number(button.dataset.key),on:button.getAttribute('aria-pressed')!=='true'};
      }
      busy=true;
      button.disabled=true;
      try {
        if (data) await api(params,data);
        if (action==='publish') drafts.delete(path);
        if (!root.isConnected) return;
        if (action==='profile') { location.hash='journal/u/'+data.name; return; }
        if (action==='publish' && (params.has('threads') || params.has('following'))) {
          location.hash='journal';
          return;
        }
        await load(action==='older');
        if (action==='publish') message('Published to the website.');
      } catch(error) { message(error.message); }
      finally { button.disabled=false; busy=false; }
    });
    root.innerHTML=tabs+'<p role="status">Opening the Journal…</p>';
    load().catch(()=>{
      root.innerHTML=tabs+'<p class="reader-note">The shared feed is unavailable here. <a href="https://cawmmunity.tech/#journal">Visit the public site</a> or <a href="#journal/samples">open the offline samples</a>.</p>';
    });
  }
  window.openJournal = openJournal;
})();
