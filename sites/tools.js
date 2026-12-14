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

// Check the declared raster size before decoding. No documents, links, scripts
// or user-selected canvas instructions are ever rendered as part of a banner.
function checkRaster(bytes, type) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const prefix = v.getUint32(0);
  let width, height;
  if (type==='image/png' && prefix===0x89504e47 && v.getUint32(4)===0x0d0a1a0a &&
      v.getUint32(8)===13 && v.getUint32(12)===0x49484452) {
    width=v.getUint32(16);
    height=v.getUint32(20);
  } else if (type==='image/jpeg' && v.getUint16(0)===0xffd8) {
    // JPEG permits metadata before its frame header.
    let p=2;
    while (p<bytes.length && bytes[p++]===255) {
      while (bytes[p]===255) ++p;
      const marker=bytes[p++], size=v.getUint16(p);
      if (size<2 || p+size>bytes.length || marker===0xda) break;
      if ([0xc0,0xc1,0xc2].includes(marker)) {
        height=v.getUint16(p+3);
        width=v.getUint16(p+5);
        break;
      }
      p+=size;
    }
  } else if (type==='image/webp' && prefix===0x52494646 && v.getUint32(8)===0x57454250) {
    const kind=v.getUint32(12);
    if (kind===0x56503820 && v.getUint16(23)===0x9d01 && bytes[25]===42) {
      width=v.getUint16(26,true)&16383;
      height=v.getUint16(28,true)&16383;
    } else if (kind===0x5650384c && bytes[20]===47) {
      const bits=v.getUint32(21,true);
      width=(bits&16383)+1;
      height=((bits>>>14)&16383)+1;
    } else if (kind===0x56503858 && !(bytes[20]&2)) {
      width=(v.getUint32(24,true)&0xffffff)+1;
      height=(v.getUint32(26,true)>>>8)+1;
    }
  }
  if (!width || !height || width>16384 || height>16384 || width*height>32000000)
    throw Error('Unsupported banner image');
}

// Ambient lights respond to taps and pointer movement. The preview and hero
// share one renderer. It sleeps when hidden and consumes no uploaded code.
function bannerLights(frame, target) {
  const canvas=document.createElement('canvas');
  canvas.className='custom-fx';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if (!ctx) return ()=>{};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const particles=Array.from({length:108},()=>({
    x:Math.random(),y:Math.random(),depth:.25+Math.random()*.75,phase:Math.random()*6.28
  }));
  let motion='off', tint, visible=false, raf=0, last=0, time=0, width=0, height=0;
  let x=.7, y=.46, targetX=x, targetY=y, lastInput=-10, pulse=-10;
  function pointer(event) {
    if (!raf) return;
    const box=frame.getBoundingClientRect();
    const px=(event.clientX-box.left)/box.width, py=(event.clientY-box.top)/box.height;
    if (!(px>=0 && px<=1 && py>=0 && py<=1)) return;
    targetX=px; targetY=py; lastInput=time;
    if (event.type==='pointerdown') { x=px; y=py; pulse=time; }
  }
  target.addEventListener('pointermove',pointer,{passive:true});
  target.addEventListener('pointerdown',pointer,{passive:true});
  function refresh() {
    const active=visible && !document.hidden && !reduced.matches &&
      motion!=='off' && width>0 && height>0 &&
      !document.documentElement.matches('[data-reading],[data-motion-paused]');
    canvas.hidden=!active;
    if (!active) { cancelAnimationFrame(raf); raf=last=0; }
    else if (!raf) raf=requestAnimationFrame(draw);
  }
  function draw(ms) {
    raf=requestAnimationFrame(draw);
    if (ms-last<32) return;
    const dt=Math.min(.064,(ms-last)/1000);
    last=ms; time+=dt;
    x+=(targetX-x)*dt*9;
    y+=(targetY-y)*dt*9;
    const cx=x*width, cy=y*height, t=time-pulse;
    const focus=Math.max(0,1-(time-lastInput)/2.6);
    const count=Math.min(particles.length,Math.ceil(width*height/6500)+20);
    ctx.clearRect(0,0,width,height);
    ctx.strokeStyle=ctx.fillStyle=tint;
    for (let i=0;i<count;i++) {
      const {x:u,y:v,depth:k,phase}=particles[i];
      const dx=(x-.5)*k, dy=(y-.5)*k;
      let px=u*width+dx*22, py=v*height+dy*16;
      ctx.globalAlpha=.24+.54*k;
      if (motion==='rain') {
        const slant=.24-dx*.7;
        py=((v+time*k*.68)%1)*(height+32)-16;
        px=(px+(height-py)*slant+width)%width;
        ctx.lineWidth=k;
        ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(px+slant*18*k,py-18*k); ctx.stroke();
      } else {
        if (motion==='embers') {
          py=(1-(v+time*.08*k)%1)*(height+30)-15;
          px+=Math.sin(time*k+phase)*13+dx*48;
        } else {
          px+=Math.cos(.22*time+phase)*8; py+=Math.sin(.26*time+phase)*9;
          if (focus && (px-cx)**2+(py-cy)**2<145**2) {
            ctx.globalAlpha=.53*k*focus;
            ctx.lineWidth=.8;
            ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(px,py); ctx.stroke();
          }
        }
        const sparkle=.5+.5*Math.cos(time*2+phase);
        ctx.globalAlpha=.25+.6*sparkle;
        const size=.72+1.9*k*sparkle;
        ctx.fillRect(px,py,size,size);
        if (sparkle>.7) {
          ctx.globalAlpha=.38*k;
          ctx.fillRect(px-size,py+.5*size,3*size,.8);
          ctx.fillRect(px+.5*size,py-size,.8,3*size);
        }
      }
    }
    if (t<1.2) {
      ctx.lineWidth=1;
      ctx.globalAlpha=.82*(1-t/1.2);
      ctx.beginPath();
      ctx.arc(cx,cy,5+90*Math.sqrt(t),0,Math.PI*2);
      ctx.stroke();
    }
  }
  const resize=new ResizeObserver(([entry])=>{
    ({width,height}=entry.contentRect);
    const scale=Math.min(devicePixelRatio,1.5,Math.sqrt(1400000/Math.max(1,width*height)));
    canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    refresh();
  });
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
  reduced.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['data-reading','data-motion-paused']});
  return (effect,color)=>{
    motion=effect; tint=color;
    if (motion!=='off' && !canvas.isConnected) {
      frame.append(canvas);
      resize.observe(frame);
      view.observe(frame);
    }
    if (motion==='off' && canvas.isConnected) {
      resize.disconnect(); view.disconnect(); canvas.remove(); visible=false;
    }
    refresh();
  };
}

// A theme changes the illustrations and ink, never the release or calculator inputs.
function gallery() {
  const presets = new Map([
    ['vale', 'The Moonlit Vale'], ['dream', 'A Hunter’s Dream'], ['hunter', 'A Hunters Dream 2'], ['xubu', 'Xubu Trad'], ['eileen', 'teh crow'],
    ['punk', 'Neon Cryptopunk'],
    ['cipher', 'White Hat'], ['gilgamesh', 'Gilgamesh'], ['enkidu', 'Enkidu'], ['shiba', 'Shiba Inu']
  ]);
  const art = document.querySelector('[data-scene-art]');
  const heroLights = bannerLights(art.closest('.scene'),art.closest('.hero,.mast'));
  const base = art.src.slice(0, -'vale.webp'.length);
  const companionArt = document.querySelector('.passage img');
  const companionBase = companionArt.src.slice(0, -'vale.webp'.length);
  const originalAlt = art.alt;
  const toggle = document.querySelector('#theme-toggle');
  const modal = document.createElement('dialog');
  modal.setAttribute('aria-labelledby', 'gallery-title');
  modal.className='theme-picker';
  modal.innerHTML = '<div class="between"><h2 id="gallery-title">Choose a theme</h2>' +
    '<button class="close" aria-label="Close themes">×</button></div>' +
    '<h3 id="preset-heading">Presets</h3><div class="visions" role="group" aria-labelledby="preset-heading"></div>';
  const choices = modal.querySelector('.visions');
  const storageKey = 'caw.illustrations.v1';
  const studioKey = 'caw.studio.v1';
  const root = document.documentElement;
  let designs = [], current = null;
  const papers=new Map([['black','#000000'],['night','#070a10'],['violet','#120b1c'],['ink','#061511']]);
  const motions=['stars','embers','rain','off'];
  const isHex = value => typeof value==='string' && /^#[a-f0-9]{6}$/i.test(value);
  const validCover = src => typeof src === 'string' && src.length < 450000 &&
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(src);
  function jpegBytes(src) {
    if (!validCover(src)) throw Error('Expected a JPEG');
    const bytes=Uint8Array.from(atob(src.slice(23)),c=>c.charCodeAt(0));
    checkRaster(bytes,'image/jpeg');
    return bytes;
  }
  function validDesign(d) {
    if (typeof d?.name!=='string' || !d.name.trim() || d.name.length>40 ||
        !presets.has(d.art) || !isHex(d.tint) || !papers.has(d.paper) ||
        (d.motion!==undefined && !motions.includes(d.motion))) return false;
    if (d.cover!==undefined && d.cover!=='') {
      try { jpegBytes(d.cover); } catch { return false; }
    }
    return true;
  }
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
    designs = studio.designs.slice(0,8).filter(validDesign);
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
    '<label>Base preset<select id="design-art"></select></label>'+
    '<label>Accent<input id="design-tint" type="color"></label>'+
    '<label>Paper<select id="design-paper"><option value="black">Black</option><option value="night">Midnight</option><option value="violet">Black iris</option><option value="ink">Pine ink</option></select></label>'+
    '<label class="cover-field">Add an image or interactive banner<input id="design-file" type="file" accept="image/jpeg,image/png,image/webp,.json" aria-describedby="banner-hint"></label>'+
    '<small id="banner-hint">JPEG, PNG or WebP up to 10 MB, or a CAW banner file. Your image stays in this browser.</small>'+
    '<div class="cover-options" hidden>'+
    '<label>Motion<select id="design-motion"><option value="stars">Constellations</option><option value="embers">Rising embers</option><option value="rain">Silver rain</option><option value="off">Still</option></select></label>'+
    '<label>Horizontal focus<input type="range" min="0" max="100" id="design-focus"></label>'+
    '<small id="motion-note"></small>'+
    '<button type="button" id="design-remove">Use preset art</button>'+
    '<button type="button" id="design-export">Download banner file</button></div>'+
    '<button type="button" id="design-save">Save &amp; apply</button>'+
    '<button type="button" id="design-copy" hidden>Save a copy</button></div>'+
    '<small role="status">Saved in this browser. Dark accents lighten for legibility.</small>';
  const savedDesigns = document.createElement('div');
  savedDesigns.className = 'designs';
  savedDesigns.setAttribute('role','group');
  savedDesigns.setAttribute('aria-label','Saved themes');
  modal.querySelector('#preset-heading').before(studio,savedDesigns);
  const field = key => studio.querySelector('#design-'+key);
  const status=studio.querySelector('[role=status]');
  const coverOptions=studio.querySelector('.cover-options');
  const hint='Changes apply to this browser only. Dark accents lighten for legibility.';
  const sample=field('preview').parentElement;
  const previewLights=bannerLights(sample,sample);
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
    title.parentElement.style.background=papers.get(field('paper').value);
    const effect=field('motion').value;
    previewLights(cover ? effect : 'off',title.style.color);
    studio.querySelector('#motion-note').textContent=(effect==='off' ? '' :
      root.matches('[data-reading],[data-motion-paused]') ? 'Motion is paused. ' :
      matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Motion is paused by your device setting. ' :
      'Move or tap the preview to stir the light. ')+'The download includes your image and effects.';
  }
  for (const id of ['art','tint','paper','name','focus','motion']) field(id).oninput=renderSample;
  function busy(flag){
    field('save').disabled=field('copy').disabled=field('export').disabled=flag;
  }
  field('remove').onclick=()=>{
    ++revision;
    cover=''; field('file').value=''; busy(false); status.textContent=hint; renderSample();
  };
  // Portable banners are data, using the same four rendering choices as the
  // editor. They contain no executable code, remote media, identity or settings
  // for any other page. Export is an explicit download, never a network upload.
  field('export').onclick=()=>{
    if (!cover) return;
    const payload={format:'caw-banner/v1',cover,motion:field('motion').value,
      focus:field('focus').valueAsNumber,tint:field('tint').value,paper:field('paper').value};
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));
    link.download='my.caw-banner.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  async function readBanner(file) {
    if (file.size>451000) throw Error('Banner file too large');
    const d=JSON.parse(await file.text());
    if (d?.format!=='caw-banner/v1' || Object.keys(d).length!==6 ||
        !motions.includes(d.motion) || !isHex(d.tint) || !papers.has(d.paper) ||
        d.focus!==focusOf(d)) throw Error('Unknown banner format');
    const bytes=jpegBytes(d.cover);
    return {settings:d,image:new Blob([bytes],{type:'image/jpeg'})};
  }
  field('file').onchange=async()=>{
    const file=field('file').files[0];
    if (!file) return;
    const currentRequest=++revision;
    const interactive=file.type==='application/json' || /\.json$/i.test(file.name);
    busy(true);
    status.textContent='Preparing your banner…';
    let picture;
    try {
      if (file.size>10485760) throw Error();
      const {settings,image}=interactive ? await readBanner(file) : {image:file};
      if (!interactive) checkRaster(new Uint8Array(await image.arrayBuffer()),image.type);
      if (currentRequest!==revision) return;
      picture=await createImageBitmap(image);
      if(currentRequest!==revision)return;
      if(picture.width>16384 || picture.height>16384 || picture.width*picture.height>32000000)throw Error();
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
          if (settings) {
            for (const key of ['focus','tint','paper','motion']) field(key).value=settings[key];
          }
          cover=encoded;
          renderSample();
          status.textContent=interactive ? 'Banner loaded. Save to apply the preview.' : hint;
          return;
        }
      }
      throw Error();
    }catch{
      if(currentRequest===revision){
        field('file').value='';
        status.textContent=interactive ? 'Choose a CAW banner file downloaded from this editor.' :
          'Choose a smaller JPEG, PNG or WebP up to 10 MB and 32 megapixels.';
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
    field('paper').value=current?.paper || (id==='vale'?'black':'night');
    field('motion').value=current?.motion || 'stars';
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
      motion:field('motion').value,cover,focus:field('focus').valueAsNumber};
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
    ++revision;
    previewLights('off');
    field('file').value='';
    field('preview').src=art.src;
    cover='';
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
      root.style.setProperty('--night',papers.get(current.paper));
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
    if(current?.cover) {
      root.dataset.customBanner='true';
      root.dataset.motion=current.motion || 'stars';
      heroLights(root.dataset.motion,accent(current.tint));
    } else {
      delete root.dataset.customBanner;
      delete root.dataset.motion;
      heroLights('off');
    }
    const caption=art.closest('.scene').querySelector('figcaption');
    caption.textContent=current?.name || presets.get(id);
    toggle.setAttribute('aria-label', 'Choose a theme. Current theme is ' + caption.textContent);
    document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--night').trim();
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    document.dispatchEvent(new CustomEvent('caw:theme'));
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
