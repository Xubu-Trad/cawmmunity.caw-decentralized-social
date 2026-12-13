'use strict';

// Keep each download self-contained. Only the two canonical sites navigate across domains.
if (['cawmmunity.tech', 'cawmmunity.codes'].includes(location.hostname)) {
  for (const link of document.links) {
    const match = /^\/(codes|tech)\.html$/.exec(link.pathname);
    if (link.origin === location.origin && match) {
      link.href = 'https://cawmmunity.' + match[1] + '/' + link.hash;
    }
  }
}

// A theme changes the illustrations and ink, never the release or calculator inputs.
function gallery() {
  const presets = new Map([
    ['vale', 'The Moonlit Vale'], ['dream', 'A Hunter’s Dream'], ['hunter', 'A Hunters Dream 2'], ['xubu', 'Xubu Trad'], ['eileen', 'teh crow'],
    ['punk', 'Neon Cryptopunk'],
    ['cipher', 'White Hat'], ['gilgamesh', 'Gilgamesh'], ['enkidu', 'Enkidu'], ['shiba', 'Shiba Inu']
  ]);
  const art = document.querySelector('[data-scene-art]');
  const base = art.src.slice(0, -'vale.webp'.length);
  const companionArt = document.querySelector('.passage img');
  const companionBase = companionArt.src.slice(0, -'vale.webp'.length);
  const originalAlt = art.alt;
  const toggle = document.querySelector('#theme-toggle');
  const modal = document.createElement('dialog');
  modal.setAttribute('aria-labelledby', 'gallery-title');
  modal.innerHTML = '<div class="between"><h2 id="gallery-title">Choose a theme</h2>' +
    '<button class="close" aria-label="Close themes">×</button></div><div class="visions"></div>';
  const choices = modal.querySelector('.visions');
  const storageKey = 'caw.illustrations.v1';
  const studioKey = 'caw.studio.v1';
  const root = document.documentElement;
  let designs = [], current = null;
  const isHex = value => /^#[a-f0-9]{6}$/i.test(value);
  const validCover = src => typeof src === 'string' && src.length < 450000 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(src);
  function accent(value) {
    const rgb = value.slice(1).match(/../g).map(n=>parseInt(n,16));
    if (rgb[0]*.21+rgb[1]*.72+rgb[2]*.07 >= 133) return value;
    return '#' + rgb.map(c=>Math.round(125+c*.51).toString(16).padStart(2,'0')).join('');
  }
  let saved, presses = 0;
  const found = new Set(['vale', 'dream']);
  try {
    const state = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(state?.found)) {
      for (const id of state.found) if (presets.has(id)) found.add(id);
    }
    if (found.has(state?.active)) saved = state.active;
  } catch { /* Storage is optional. */ }
  // A shareable cosmetic unlock. Each domain has its own storage.
  const params = new URL(location.href).searchParams;
  const requested = params.get('theme');
  if (requested === 'hunter' && params.get('sigil') === '5') found.add('hunter');
  try {
    const studio = JSON.parse(localStorage.getItem(studioKey));
    designs = studio.designs.filter(d => typeof d?.name==='string' && d.name.length<=40 &&
      presets.has(d.art) && isHex(d.tint) && ['night','violet','ink'].includes(d.paper) &&
      (!d.cover || validCover(d.cover))).slice(0,8);
    current = designs.find(d=>d.name===studio.current && d.art===(requested||saved)) || null;
  } catch { /* Custom artwork choices remain usable for the session. */ }
  function saveStudio() {
    try { localStorage.setItem(studioKey,JSON.stringify({designs,current:current?.name})); return true; }
    catch { return false; }
  }
  function choose(id, design=null) {
    current = design;
    saveStudio();
    select(id,true);
    if (/^https?:$/.test(location.protocol)) history.replaceState(history.state,'',themeURL(location.href,id));
    modal.close();
  }
  function themeURL(href, id) {
    const url = new URL(href);
    url.searchParams.set('theme', id);
    if (id === 'hunter') url.searchParams.set('sigil', '5');
    else url.searchParams.delete('sigil');
    return url.href;
  }
  function preview(button) {
    const image = new Image();
    image.alt = '';
    image.src = base + button.dataset.preset + '.webp';
    button.prepend(image);
  }
  for (const [id, name] of presets) {
    const button = document.createElement('button');
    if (id === 'hunter' && !found.has(id)) {
      button.dataset.unlock = id;
      button.innerHTML = '<span class="moon-dots" aria-hidden="true">' + '<i></i>'.repeat(5) +
        '</span>Moon silver<span class="moon-hint" aria-live="polite">Press 5 times to unlock</span>';
    } else {
      button.dataset.preset = id;
      button.textContent = name;
    }
    button.addEventListener('click', () => {
      if (button.dataset.unlock) {
        button.querySelectorAll('i')[presses++].classList.add('lit');
        if (presses < 5) {
          button.querySelector('.moon-hint').textContent = (5 - presses) + ' more to unlock';
          return;
        }
        delete button.dataset.unlock;
        button.dataset.preset = id;
        button.textContent = name;
        preview(button);
      }
      choose(id);
    });
    choices.append(button);
  }
  document.body.append(modal);
  const studio = document.createElement('details');
  studio.className='customize';
  studio.innerHTML='<summary>Create your own theme</summary><div class="studio">'+
    '<div class="cover-sample"><img id="design-preview" alt=""><strong id="design-title"></strong></div>'+
    '<label>Theme name<input id="design-name" maxlength="40" placeholder="Name this theme"></label>'+
    '<label>Illustration<select id="design-art"></select></label>'+
    '<label>Accent<input id="design-tint" type="color"></label>'+
    '<label>Paper<select id="design-paper"><option value="night">Midnight</option><option value="violet">Black iris</option><option value="ink">Pine ink</option></select></label>'+
    '<label class="cover-field">Personal banner (optional)<input id="design-file" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    '<div class="cover-options" hidden><label>Focus<input type="range" min="0" max="100" id="design-focus"></label>'+
    '<button type="button" id="design-remove">Use preset art</button></div>'+
    '<button type="button" id="design-save">Save &amp; apply</button>'+
    '<button type="button" id="design-copy" hidden>Save a copy</button></div>'+
    '<small role="status">Saved in this browser. Dark accents lighten for legibility.</small>';
  const savedDesigns = document.createElement('div');
  savedDesigns.className = 'designs';
  choices.before(studio,savedDesigns);
  const field = key => studio.querySelector('#design-'+key);
  const status=studio.querySelector('[role=status]');
  const coverOptions=studio.querySelector('.cover-options');
  const hint='Only on this browser. Your banner stays private. Choose a wide JPEG, PNG or WebP up to 10 MB.';
  const focusOf=d=>Number.isInteger(d?.focus) && d.focus>=0 && d.focus<=100 ? d.focus : 60;
  let cover='', revision=0;
  function renderSample(){
    const img=field('preview');
    img.src=cover || base+field('art').value+'.webp';
    img.style.objectPosition=cover ? field('focus').value+'% center' : '77% 35%';
    coverOptions.hidden=!cover;
    const title=field('title');
    title.textContent=field('name').value.trim()||'Your theme';
    title.style.color=accent(field('tint').value);
    title.parentElement.style.background=({night:'#070a10',violet:'#120b1c',ink:'#061511'})[field('paper').value];
  }
  for (const id of ['art','tint','paper','name','focus']) field(id).oninput=renderSample;
  function busy(flag){
    field('save').disabled=field('copy').disabled=flag;
  }
  field('remove').onclick=()=>{
    ++revision;
    cover=''; field('file').value=''; busy(false); status.textContent=hint; renderSample();
  };
  field('file').onchange=async()=>{
    const file=field('file').files[0];
    if (!file) return;
    const currentRequest=++revision;
    busy(true);
    status.textContent='Preparing your banner…';
    let picture;
    try {
      if(!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10485760) throw Error();
      picture=await createImageBitmap(file);
      if(currentRequest!==revision)return;
      if(picture.width*picture.height>32000000)throw Error();
      const canvas=document.createElement('canvas');
      const zoom=Math.min(1,2160/picture.width,1200/picture.height);
      const ctx=canvas.getContext('2d',{alpha:false});
      for(let pass=0;pass<5;pass++){
        canvas.width=Math.max(1,Math.round(picture.width*zoom*.85**pass));
        canvas.height=Math.max(1,Math.round(picture.height*zoom*.85**pass));
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(picture,0,0,canvas.width,canvas.height);
        const encoded=canvas.toDataURL('image/jpeg',.9);
        if(validCover(encoded)){
          cover=encoded; renderSample(); status.textContent=hint; return;
        }
      }
      throw Error();
    }catch{
      if(currentRequest===revision){
        field('file').value='';
        status.textContent='Choose a smaller JPEG, PNG or WebP up to 10 MB and 32 megapixels.';
      }
    }finally{
      picture?.close();
      if(currentRequest===revision)busy(false);
    }
  };
  function prepareStudio() {
    const id = root.dataset.theme;
    field('name').value=current?.name||presets.get(id);
    field('art').replaceChildren(...[...presets].filter(([key])=>key!=='hunter'||found.has(key))
      .map(([key,label])=>new Option(label,key,false,key===id)));
    field('paper').value=current?.paper || 'night';
    field('tint').value=current?.tint || getComputedStyle(root).getPropertyValue('--neon').trim();
    ++revision; busy(false); cover=current?.cover||'';
    field('focus').value=focusOf(current); field('file').value='';
    field('copy').hidden=!current; status.textContent=hint; renderSample();
    savedDesigns.replaceChildren();
    for(const d of designs) {
      if (d.art==='hunter' && !found.has(d.art)) continue;
      const item = document.createElement('span');
      const apply = document.createElement('button'), remove = document.createElement('button');
      apply.textContent=d.name;
      apply.style.color=accent(d.tint);
      apply.onclick=()=>choose(d.art,d);
      remove.textContent='×';
      remove.setAttribute('aria-label','Delete theme '+d.name);
      remove.onclick=()=>{
        designs=designs.filter(v=>v!==d);
        if (d===current) { current=null; select(id,true); }
        saveStudio();
        prepareStudio();
      };
      item.append(apply,remove);
      savedDesigns.append(item);
    }
  }
  field('save').onclick=()=>saveDesign(false);
  field('copy').onclick=()=>saveDesign(true);
  function saveDesign(copy){
    const name=field('name').value.trim();
    if (!name) return field('name').focus();
    const other=designs.filter(d=>copy || d!==current);
    if (other.some(d=>d.name===name)) {
      studio.querySelector('[role=status]').textContent='Choose a different name. You already have a theme with that name.';
      return;
    }
    if (other.length>=8) {
      studio.querySelector('[role=status]').textContent='Remove a saved theme to make room for another.';
      return;
    }
    const design={name,art:field('art').value,tint:field('tint').value,paper:field('paper').value,
      cover,focus:field('focus').valueAsNumber};
    const previous=designs, old=current;
    designs=[design,...other];
    current=design;
    if (!saveStudio()) {
      designs=previous;current=old;
      status.textContent='Browser storage is full or disabled. Free space or use a smaller banner.';
      return;
    }
    choose(design.art,design);
  }
  modal.addEventListener('keydown', event => {
    if (event.target.closest('input,select,textarea')) return;
    const lock = choices.querySelector('[data-unlock]');
    if (!lock || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    if (event.key === '5' && !event.repeat) {
      event.preventDefault();
      lock.focus();
      lock.click();
    }
  });
  modal.addEventListener('close', () => {
    const lock = choices.querySelector('[data-unlock]');
    if (!lock) return;
    presses = 0;
    lock.querySelectorAll('i').forEach(dot => dot.classList.remove('lit'));
    lock.querySelector('.moon-hint').textContent = 'Press 5 times to unlock';
  });
  modal.querySelector('.close').onclick = () => modal.close();
  modal.onclick = e => {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
      if (e.target === modal) modal.close();
    }
  };
  toggle.onclick = () => {
    studio.open=false;
    prepareStudio();
    if (!choices.querySelector('img')) choices.querySelectorAll('[data-preset]').forEach(preview);
    modal.showModal();
    choices.querySelector('[aria-pressed="true"]').focus();
  };
  toggle.hidden = false;
  const companions = Array.from(document.links).filter(a =>
    (a.protocol === 'https:' && ['cawmmunity.tech','cawmmunity.codes'].includes(a.host) && a.host !== location.host) ||
    (a.origin === location.origin && a.pathname !== location.pathname && /\/(tech|codes|index)\.html$/.test(a.pathname)));
  function select(id, remember) {
    document.documentElement.dataset.theme = id;
    for (const key of ['--neon','--night','--shine','--gold']) root.style.removeProperty(key);
    if (current && current.art===id) {
      root.style.setProperty('--neon',accent(current.tint));
      root.style.setProperty('--night',({night:'#070a10',violet:'#120b1c',ink:'#061511'})[current.paper]);
      root.style.setProperty('--shine','color-mix(in srgb,var(--neon) 63%,white)');
      root.style.setProperty('--gold','#e6cd95');
    }
    const src = current?.cover || base + id + '.webp';
    art.style.objectPosition=current?.cover ? focusOf(current)+'% center' : '';
    art.toggleAttribute('data-personal',Boolean(current?.cover));
    if (src !== art.src) art.src = src;
    const other = companionBase + id + '.webp';
    if (other !== companionArt.src) companionArt.src = other;
    art.alt = id === 'vale' ? originalAlt : presets.get(id) +
      (document.body.classList.contains('docs') ? ' studying a manuscript by candlelight.' : ' overlooking a moonlit city of spires.');
    if (id === 'dream') art.alt = document.body.classList.contains('docs')
      ? 'Two hunters consult a ledger beneath a green eclipse in a vaulted library.'
      : 'A feathered hunter watches over a moonlit garden of white flowers.';
    if (id === 'hunter') art.alt = document.body.classList.contains('docs')
      ? 'A dark-haired hunter and a crow study a tablet in a moonlit observatory.'
      : 'A dark-haired hunter in a high black collar looks up as pages blow past a ruined abbey.';
    if (id === 'punk') art.alt = 'A pixel-art courier and a neon crow against a cathedral of cyan and magenta light.';
    if(current?.cover) art.alt=current.name+' personal banner';
    art.nextElementSibling.textContent = current?.name || presets.get(id);
    toggle.setAttribute('aria-label', 'Choose a theme. Current theme is ' + art.nextElementSibling.textContent);
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    if (!remember) return;
    for (const link of companions) link.href = themeURL(link.href, id);
    found.add(id);
    try {
      localStorage.setItem(storageKey, JSON.stringify({active:id, found:[...found]}));
    } catch { /* The URL and links carry the choice when storage is unavailable. */ }
  }
  const id = presets.has(requested) && (requested !== 'hunter' || found.has(requested)) ? requested : saved;
  select(id || 'vale', Boolean(id));
  field('preview').src=art.src;
}
gallery();

const fees = document.querySelector('.fees');
if (fees) {
  // Appendix proposal. Each pair holds the direct payment and other stakers' share.
  const rates = {post: [0, 5000], like: [1600, 400], recaw: [2000, 2000], follow: [24000, 6000]};
  const number = new Intl.NumberFormat('en-US');
  function update() {
    let direct = 0, pool = 0;
    for (const input of fees.querySelectorAll('input:checked')) {
      direct += rates[input.name][0];
      pool += rates[input.name][1];
    }
    fees.querySelector('#direct').textContent = number.format(direct);
    fees.querySelector('#pool').textContent = number.format(pool);
    fees.querySelector('#total').textContent = number.format(pool + direct);
  }
  update();
  fees.addEventListener('change', update);
  window.addEventListener('pageshow', update);
}

const checker = document.querySelector('#checker');
if (checker && window.crypto?.subtle) {
  const input = checker.querySelector('input');
  const result = checker.querySelector('output');
  const expected = document.querySelector('#digest').textContent;
  checker.hidden = false;
  document.querySelector('#fallback').hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) {
      result.textContent = 'Waiting for a file';
    } else if (file.size > 1024 * 1024) {
      result.textContent = 'File too large. Select the saved sample under 1 MiB.';
    } else {
      result.textContent = 'Comparing…';
      try {
        const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const actual = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
        if (file !== input.files[0]) return;
        result.textContent = actual === expected
          ? 'Match. The SHA-256 agrees with the sample.'
          : 'Different file. Its SHA-256 is ' + actual;
      } catch {
        if (file === input.files[0]) result.textContent = 'Could not read the file. Try the command below.';
      }
    }
  });
}

for (const code of document.querySelectorAll('pre > code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      button.textContent = 'Selected for copying';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });
  code.parentElement.prepend(button);
}
