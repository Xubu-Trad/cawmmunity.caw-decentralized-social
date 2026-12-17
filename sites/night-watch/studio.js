function gallery() {
  const {message:t, bind} = window.cawLanguage;
  const presets = new Map([
    ['vale', 'The Moonlit Vale'], ['king', 'The Old King'], ['dream', 'A Hunter’s Dream'], ['hunter', 'A Hunter’s Dream II'], ['xubu', 'Xubu Trad'], ['eileen', 'teh crow'],
    ['ryoshi','Ryoshi'],
    ['punk', 'Neon Cryptopunk'],
    ['cipher', 'White Hat'], ['gilgamesh', 'Gilgamesh'], ['enkidu', 'Enkidu'], ['shiba', 'Shiba Inu']
  ]);
  const allPresets=new Map(presets);
  allPresets.set('blank',t('watch.blank'));
  const art = document.querySelector('[data-scene-art]');
  const heroLights = bannerLights(art.closest('.scene'),art.closest('.hero,.mast'));
  const base = art.src.slice(0, -'vale.webp'.length);
  const companionArt = document.querySelector('.passage img');
  const companionBase = companionArt.src.slice(0, -'vale.webp'.length);
  const originalAlt = art.alt;
  function imageFor(id, companion=false) {
    if (id==='ryoshi') {
      const plate=companion?'shrine':document.body.dataset.entrance==='codes'?'desk':'lake';
      return new URL('ryoshi-'+plate+'.webp',base).href;
    }
    return (companion?companionBase:base)+(id==='blank'?'vale':id)+'.webp';
  }
  const toggle = document.querySelector('#theme-toggle');
  const modal = document.createElement('dialog');
  modal.setAttribute('aria-labelledby', 'gallery-title');
  modal.className='theme-picker';
  modal.innerHTML = '<div class="between"><h2 id="gallery-title" data-msg="theme.choose"></h2>' +
    '<button class="close" data-access="theme.close">×</button></div>' +
    '<h3 id="preset-heading" data-msg="theme.presets"></h3><div class="visions" role="group" aria-labelledby="preset-heading"></div>';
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
        !allPresets.has(d.art) || !isHex(d.tint) || !papers.has(d.paper) ||
        (d.panel!==undefined && (!isHex(d.panel)||!Number.isInteger(d.opacity)||d.opacity<0||d.opacity>100)) ||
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
  let saved;
  try {
    const state = JSON.parse(localStorage.getItem(storageKey));
    if (allPresets.has(state?.active)) saved=state.active;
  } catch { /* Storage is optional. */ }
  // Every illustration is immediately available, including older bookmarked links.
  const params = new URL(location.href).searchParams;
  const requested = params.get('theme');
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
    dirty=false;
    saveStudio();
    if (design?.panel)choosePanel('custom');
    select(id,true);
    if (/^https?:$/.test(location.protocol)) history.replaceState(history.state,'',themeURL(location.href,id));
    modal.close();
  }
  function themeURL(href, id) {
    const url = new URL(href);
    url.searchParams.set('theme', id);
    url.searchParams.delete('sigil');
    return url.href;
  }
  function preview(button) {
    const image = new Image();
    image.alt = '';
    image.loading='lazy';
    image.decoding='async';
    image.src=imageFor(button.dataset.preset);
    button.prepend(image);
  }
  for (const [id, name] of presets) {
    const button = document.createElement('button');
    button.dataset.preset = id;
    button.type='button';
    button.textContent = name;
    button.addEventListener('click',()=>choose(id));
    choices.append(button);
  }
  document.body.append(modal);
  const studio = document.createElement('details');
  studio.className='customize';
  studio.innerHTML=`<summary data-msg="theme.make"></summary><div class="studio">
    <div class="cover-sample"><img id="design-preview" alt=""><strong id="design-title"></strong></div>
    <label class="pigment-line"><span data-msg="theme.base"></span><select id="design-art"></select></label>
    <button id="design-restore" type="button" data-msg="watch.restore"></button>
    <label class="pigment-line"><span data-msg="theme.name"></span><input id="design-name" maxlength="40" data-hint="theme.hint" translate="no" dir="auto"></label>
    <label class="pigment-line"><span data-msg="theme.tint"></span><input id="design-tint" type="color"></label>
    <label class="pigment-line"><span data-msg="theme.paper"></span><select id="design-paper">
      <option value="black" data-msg="theme.black"></option><option value="night" data-msg="theme.night"></option>
      <option value="violet" data-msg="theme.violet"></option><option value="ink" data-msg="theme.ink"></option>
    </select></label>
    <fieldset class="pigment">
      <legend data-msg="lf.panel"></legend>
      <label class="pigment-line"><span data-msg="watch.panel"></span><input id="design-panel" type="color"></label>
      <div class="pigment-parts" dir="ltr">
        <label>HEX<input id="design-hex" type="text" spellcheck="false" autocomplete="off" autocapitalize="characters" maxlength="7" aria-describedby="design-warn"></label>
        <label>R<input id="design-r" type="number" inputmode="numeric" min="0" max="255" required></label>
        <label>G<input id="design-g" type="number" inputmode="numeric" min="0" max="255" required></label>
        <label>B<input id="design-b" type="number" inputmode="numeric" min="0" max="255" required></label>
      </div>
      <label class="pigment-line"><span data-msg="watch.opacity"></span>
        <span class="pigment-range"><input id="design-opacity" type="range" value="94" min="0" max="100" step="1"><output for="design-opacity" dir="ltr" id="design-value"></output></span></label>
      <div id="design-panel-paper">
        <div id="design-swatch">
          <strong id="design-sample-heading" data-msg="lf.feed"></strong>
          <span data-msg="lf.demo"></span>
        </div>
      </div>
      <div class="pigment-proof"><span data-msg="watch.contrast"></span> <bdi id="design-ratio" dir="ltr"></bdi></div>
      <small id="design-warn" aria-live="polite" hidden></small>
    </fieldset>
    <label class="cover-field"><span data-msg="theme.upload"></span><input id="design-file" type="file" accept="image/jpeg,image/png,image/webp,.json" aria-describedby="banner-hint"></label>
    <small id="banner-hint" data-msg="theme.file"></small>
    <div class="cover-options" hidden>
    <label><span data-msg="theme.motion"></span><select id="design-motion">
      <option value="stars" data-msg="theme.stars"></option><option value="embers" data-msg="theme.embers"></option>
      <option value="rain" data-msg="theme.rain"></option><option value="off" data-msg="theme.still"></option>
    </select></label>
    <label><span data-msg="theme.position"></span><input type="range" min="0" max="100" id="design-focus"></label>
    <small id="motion-note"></small>
    <button type="button" id="design-remove" data-msg="theme.remove"></button>
    <button type="button" id="design-export" data-msg="theme.export"></button></div>
    <button type="button" id="design-save" data-msg="theme.save"></button>
    <button type="button" id="design-copy" hidden data-msg="theme.copy"></button></div>
    <small role="status" data-msg="theme.local"></small>`;
  const savedDesigns = document.createElement('div');
  savedDesigns.className = 'designs';
  savedDesigns.setAttribute('role','group');
  savedDesigns.dataset.access='theme.saved';
  modal.querySelector('#preset-heading').before(studio,savedDesigns);
  const field = key => studio.querySelector('#design-'+key);
  const status=studio.querySelector('[role=status]');
  const coverOptions=studio.querySelector('.cover-options');
  const hint='theme.local';
  const sample=field('preview').parentElement;
  const previewLights=bannerLights(sample,sample);
  const focusOf=d=>Number.isInteger(d?.focus) && d.focus>=0 && d.focus<=100 ? d.focus : 60;
  let cover='', revision=0;
  // The swatch uses the actual composited background. Text adapts independently
  // of the author's chosen color and opacity, including black, white and 0%.
  const asRGB=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16));
  const asHex=rgb=>'#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
  const mix=(a,b,f)=>asHex(asRGB(a).map((n,i)=>n*f+asRGB(b)[i]*(1-f)));
  const luminance=hex=>asRGB(hex).reduce((v,n,i)=>{
    n/=255;
    return v+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  },0);
  const ratio=(a,b)=>{
    const x=luminance(a)+.05,y=luminance(b)+.05;
    return Math.max(x,y)/Math.min(x,y);
  };
  function legible(fg,bg) {
    if (ratio(fg,bg)>=4.5) return fg;
    const end=ratio('#ffffff',bg)>ratio('#000000',bg)?'#ffffff':'#000000';
    for(let i=1;i<20;i++){
      const next=mix(end,fg,i/20);
      if (ratio(next,bg)>=4.5) return next;
    }
    return end;
  }
  function palette(color,opacity,paper,tint) {
    const under=papers.get(paper)||'#070a10',effective=mix(color,under,opacity/100);
    const ink=legible('#f6f5eb',effective), light=legible(tint,effective);
    return {ink, light, muted:legible(mix(ink,effective,.72),effective), effective,
      base:ratio('#f6f5eb',effective), label:ratio(ink,effective), accent:ratio(tint,effective),
      background:'rgb('+asRGB(color).join(' ')+' / '+opacity+'%)'};
  }
  function renderGlass() {
    const active=current?.panel && root.dataset.lantern==='custom' && !root.hasAttribute('data-reading');
    root.toggleAttribute('data-custom-panel',!!active);
    for (const key of ['surface','ink','muted','shine','ground','border']) root.style.removeProperty('--pigment-'+key);
    if(!active)return;
    const v=palette(current.panel,current.opacity,current.paper,current.tint);
    const fields={surface:v.background,ink:v.ink,muted:v.muted,shine:v.light,ground:v.effective,
      border:mix(v.light,v.effective,.68)};
    for (const [key,value] of Object.entries(fields))root.style.setProperty('--pigment-'+key,value);
  }
  const paintPref='caw.lantern.appearance.1';
  function choosePanel(pref) {
    root.dataset.lantern=pref;
    try{localStorage.setItem(paintPref,pref);}catch{}
    const box=document.querySelector('#lf-color');
    if(box)box.value=pref==='custom'&&!current?.panel?'green':pref;
    renderGlass();
  }
  const rgb=['r','g','b'].map(field);
  let editing=null, chosenArt='', inFlight=false, dirty=false;
  function original(id) {
    const swatch=choices.querySelector('[data-preset="'+id+'"]');
    const color=swatch?getComputedStyle(swatch).getPropertyValue('--neon').trim():'';
    const tint=isHex(color)?color:'#39ff77';
    return {name:allPresets.get(id)||'',art:id,tint,paper:id==='vale'?'black':'night',
            motion:'stars',focus:60,panel:'#0a1814',opacity:94,cover:''};
  }
  function colorControls(value) {
    field('panel').value=value;
    field('hex').value=value.toUpperCase();
    asRGB(value).forEach((channel,i)=>{rgb[i].value=channel;});
    [field('hex'),...rgb].forEach(input=>input.removeAttribute('aria-invalid'));
  }
  function updatePanel() {
    const swatch=field('swatch'), v=palette(field('panel').value,field('opacity').valueAsNumber,
      field('paper').value,field('tint').value);
    field('panel-paper').style.backgroundColor=papers.get(field('paper').value);
    swatch.style.backgroundColor=v.background;
    swatch.style.color=v.ink;
    swatch.style.borderColor=v.light;
    field('sample-heading').style.color=v.light;
    field('value').textContent=field('opacity').value+'%';
    field('ratio').textContent=v.label.toFixed(2)+' ∶ 1';
    const invalid=studio.querySelector('[aria-invalid=true]');
    const warn=field('warn');
    warn.hidden=!invalid && v.base>=4.5 && v.accent>=4.5;
    if (!warn.hidden) bind(warn,invalid?(invalid===field('hex')?'watch.bad':'watch.rgb'):'watch.adjust');
    field('save').disabled=field('copy').disabled=!!invalid||inFlight;
  }
  function initPanel() {
    field('panel').oninput=()=>{colorControls(field('panel').value);updatePanel();};
    field('hex').oninput=()=>{
      const value=field('hex').value.trim().replace(/^#?/,'#');
      if (isHex(value))colorControls(value);
      else field('hex').setAttribute('aria-invalid','true');
      updatePanel();
    };
    for (const c of rgb)c.oninput=()=>{
      for (const item of rgb) {
        if (!Number.isInteger(item.valueAsNumber)||item.valueAsNumber<0||item.valueAsNumber>255)
          item.setAttribute('aria-invalid','true');
        else item.removeAttribute('aria-invalid');
      }
      if (!rgb.some(e=>e.hasAttribute('aria-invalid')))colorControls(asHex(rgb.map(e=>e.valueAsNumber)));
      updatePanel();
    };
    field('opacity').oninput=updatePanel;
    field('restore').onclick=()=>{
      applyToEditor({...original(field('art').value),name:field('name').value});
      dirty=true;
      field('name').focus({preventScroll:true});
    };
    field('art').onchange=()=>{
      const next=original(field('art').value);
      const entered=field('name').value;
      if (entered!==chosenArt || editing) next.name=entered;
      // A base switch updates inherited choices. Keep an intentional upload.
      if(cover)Object.assign(next,{cover,motion:field('motion').value,focus:field('focus').valueAsNumber});
      applyToEditor(next);
      dirty=true;
    };
    for(const input of ['name','tint','paper','panel','opacity','motion','focus']){
      const btn=bind(document.createElement('button'),'watch.reset');
      btn.type='button';btn.className='pigment-reset';btn.dataset.reset=input;
      const el=field(input);
      const tag=el.closest('label')?.querySelector('[data-msg]');
      const box=el.closest('label');
      if(tag && !tag.id)tag.id='reset-label-'+input;
      if(tag){btn.id='reset-'+input;btn.setAttribute('aria-labelledby',btn.id+' '+tag.id);}
      btn.onclick=()=>{
        const prior=original(field('art').value);
        if(input==='panel')colorControls(prior.panel);
        else if(input==='name')el.value=editing?.name||prior.name;
        else el.value=prior[input];
        dirty=true;
        renderSample();
      };
      if (box)box.after(btn);
    }
    // Keep unsaved choices while the visitor closes and reopens this tab's dialog.
    studio.addEventListener('input',()=>{dirty=true;});
  }
  function applyToEditor(design){
    ++revision;inFlight=false;
    const d={...original(design.art),...design};
    chosenArt=original(design.art).name;
    field('file').value='';
    for (const key of ['name','art','tint','paper','motion','opacity'])field(key).value=d[key];
    field('focus').value=focusOf(d);
    colorControls(d.panel);
    cover=d.cover||'';
    field('copy').hidden=!editing;
    busy(false);
    bind(status,hint);
    renderSample();
  }
  function editSaved(item) {
    editing=item;
    applyToEditor(item||original(root.dataset.theme));
    dirty=false;
    studio.open=true;
    studio.scrollIntoView({block:'start',behavior:'instant'});
    field('name').focus({preventScroll:true});
  }
  document.addEventListener('caw:panel',e=>{
    if(e.detail!=='custom') {
      if (['theme','green'].includes(e.detail))choosePanel(e.detail);
      return;
    }
    if (current?.panel) choosePanel('custom');
    else {
      if(!modal.open)toggle.click();
      studio.open=true;
      field('panel').scrollIntoView({block:'center',behavior:'instant'});
      field('panel').focus({preventScroll:true});
      const box=document.querySelector('#lf-color');
      if(box)box.value=root.dataset.lantern==='theme'?'theme':'green';
    }
  });
  new MutationObserver(renderGlass).observe(root,{attributeFilter:['data-lantern','data-reading']});
  document.addEventListener('caw:panel-init',()=>{
    if(!current?.panel && root.dataset.lantern==='custom') {
      const pref=document.querySelector('#lf-color');
      if(pref)pref.value='green';
    }
    renderGlass();
  });
  initPanel();
  function renderSample(){
    const img=field('preview');
    img.src=cover || imageFor(field('art').value);
    img.hidden=!cover&&field('art').value==='blank';
    img.style.objectPosition=cover ? field('focus').value+'% center' : '77% 35%';
    coverOptions.hidden=!cover;
    const title=field('title');
    title.textContent=field('name').value.trim()||t('theme.cover');
    title.style.color=accent(field('tint').value);
    title.parentElement.style.background=papers.get(field('paper').value);
    const effect=field('motion').value;
    previewLights(cover ? effect : 'off',title.style.color);
    const stopped=root.matches('[data-reading],[data-motion-paused]') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    studio.querySelector('#motion-note').textContent=effect==='off' ? t('theme.effects') :
      stopped ? t('theme.paused')+' '+t('theme.effects') : t('theme.move');
    updatePanel();
  }
  for (const id of ['art','tint','paper','name','focus','motion']) field(id).oninput=renderSample;
  function busy(flag){
    inFlight=flag;
    field('export').disabled=flag;
    updatePanel();
  }
  field('remove').onclick=()=>{
    dirty=true;
    ++revision;
    cover=''; field('file').value=''; busy(false); bind(status,hint); renderSample();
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
    dirty=true;
    const file=field('file').files[0];
    if (!file) return;
    const currentRequest=++revision;
    const interactive=file.type==='application/json' || /\.json$/i.test(file.name);
    busy(true);
    bind(status,'theme.wait');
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
          bind(status,interactive ? 'theme.loaded' : hint);
          return;
        }
      }
      throw Error();
    }catch{
      if(currentRequest===revision){
        field('file').value='';
        bind(status,interactive ? 'theme.badFile' : 'theme.tooBig');
      }
    }finally{
      picture?.close();
      if(currentRequest===revision)busy(false);
    }
  };
  function prepareStudio() {
    const id = root.dataset.theme;
    const baseChoice=dirty && allPresets.has(field('art').value)?field('art').value:id;
    field('art').replaceChildren(...[...allPresets].map(([key,label])=>new Option(label,key,false,key===baseChoice)));
    if (!dirty) {
      editing=current;
      applyToEditor(current||original(id));
    }
    savedDesigns.replaceChildren();
    for(const d of designs) {
      const item = document.createElement('div');
      item.className='design-item';
      const apply = document.createElement('button'), remove = document.createElement('button');
      apply.textContent=d.name;
      apply.dir='auto';
      apply.style.color=accent(d.tint);
      apply.setAttribute('aria-pressed',String(d===current));
      apply.onclick=()=>choose(d.art,d);
      const edit=bind(document.createElement('button'),'watch.edit');
      const copy=bind(document.createElement('button'),'watch.duplicate');
      for(const action of [apply,edit,copy,remove])action.type='button';
      edit.onclick=()=>editSaved(d);
      copy.onclick=()=>{
        editSaved(d);
        editing=null;
        field('copy').hidden=true;
        field('name').value=nextName(d.name);
        renderSample();
        dirty=true;
        field('name').select();
      };
      remove.textContent='×';
      remove.dataset.access='theme.delete';
      remove.dataset.values=JSON.stringify({name:d.name});
      remove.setAttribute('aria-label',t('theme.delete',{name:d.name}));
      remove.onclick=()=>{
        if (!confirm(t('watch.clear')))return;
        const previous=designs, active=current;
        designs=designs.filter(v=>v!==d);
        if (d===current)current=null;
        if(!saveStudio()){
          designs=previous;current=active;
          studio.open=true;bind(status,'theme.storage');
          return;
        }
        if (active===d) select(id==='blank'?'vale':id,true);
        if (editing===d)dirty=false;
        prepareStudio();
      };
      item.append(apply,edit,copy,remove);
      savedDesigns.append(item);
    }
  }
  function nextName(name) {
    let count=2,candidate;
    do {
      const suffix=' ('+(count++)+')';
      candidate=name.slice(0,40-suffix.length).trimEnd()+suffix;
    }while(designs.some(d=>d.name===candidate));
    return candidate;
  }
  field('save').onclick=()=>saveDesign(false);
  field('copy').onclick=()=>saveDesign(true);
  function saveDesign(copy){
    let name=field('name').value.trim();
    if (!name) return field('name').focus();
    if(inFlight||studio.querySelector('[aria-invalid=true]'))return;
    const other=designs.filter(d=>copy || d!==editing);
    if (copy && other.some(d=>d.name===name))name=nextName(name);
    if (other.some(d=>d.name===name)) {
      bind(status,'theme.duplicate');
      return;
    }
    if (other.length>=8) {
      bind(status,'theme.full');
      return;
    }
    const design={name,art:field('art').value,tint:field('tint').value,paper:field('paper').value,
      motion:field('motion').value,cover,focus:field('focus').valueAsNumber,
      panel:field('panel').value,opacity:field('opacity').valueAsNumber};
    if(!validDesign(design)){bind(status,'theme.badFile');return;}
    const previous=designs, old=current;
    designs=[design,...other];
    current=design;
    if (!saveStudio()) {
      designs=previous;current=old;
      bind(status,'theme.storage');
      return;
    }
    choose(design.art,design);
  }
  modal.addEventListener('close', () => {
    ++revision;
    previewLights('off');
    field('file').value='';
    if (!dirty) {
      field('preview').src=art.src;
      cover='';
    }
    busy(false);
  });
  modal.querySelector('.close').onclick = () => modal.close();
  modal.onclick = e => {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
      if (e.target === modal) modal.close();
    }
  };
  toggle.onclick = () => {
    studio.open=dirty;
    prepareStudio();
    if (dirty)renderSample();
    if (!choices.querySelector('img')) choices.querySelectorAll('[data-preset]').forEach(preview);
    modal.showModal();
    modal.querySelector('.close').focus({preventScroll:true});
    modal.scrollTop=0;
  };
  toggle.hidden = false;
  const companions = Array.from(document.links).filter(a =>
    (a.protocol === 'https:' && ['cawmmunity.tech','cawmmunity.codes'].includes(a.host) && a.host !== location.host) ||
    (a.origin === location.origin && a.pathname !== location.pathname && /\/(tech|codes|index|decisions)\.html$/.test(a.pathname)));
  function describe(id){
    const docs=document.body.classList.contains('docs');
    const key={vale:docs?'guide':'vale',dream:docs?'dreamGuide':'dream',
      hunter:docs?'hunterGuide':'hunter',punk:'punk'}[id];
    if(id==='king') {
      presets.set(id,t('gate.king'));
      art.closest('.scene').querySelector('figcaption').textContent=current?.name||t('gate.king');
    }
    const name=current?.name || allPresets.get(id);
    art.alt=current?.cover ? t('theme.custom',{name}) : id==='ryoshi' ? t(docs?'watch.desk':'watch.ryoshi') : id==='blank' ? '' : id==='king' ? t(docs?'gate.mirror':'gate.woods') : key ? t('theme.'+key) :
      t(docs?'theme.study':'theme.city',{name:presets.get(id)});
    toggle.setAttribute('aria-label',t('theme.current',{name}));
  }
  function kingName(){
      choices.querySelector('[data-preset="vale"]').dataset.caption=t('watch.default');
      presets.set('king',t('gate.king'));
      const item=choices.querySelector('[data-preset="king"]');
      allPresets.set('king',t('gate.king'));
      allPresets.set('blank',t('watch.blank'));
      const option=field('art').querySelector('[value=blank]');
      if(option)option.textContent=t('watch.blank');
      if(item) {
        for(const text of item.childNodes)if(text.nodeType===3)text.nodeValue=t('gate.king');
      }
    }
    kingName();
    document.addEventListener('caw:language',()=>{kingName();describe(root.dataset.theme)});
  function select(id, remember) {
    document.documentElement.dataset.theme = id;
    for (const key of ['--neon','--night','--shine','--gold','--seal-tint']) root.style.removeProperty(key);
    if (current && current.art===id) {
      root.style.setProperty('--seal-tint',current.tint);
      root.style.setProperty('--neon',accent(current.tint));
      root.style.setProperty('--night',papers.get(current.paper));
      root.style.setProperty('--shine','color-mix(in srgb,var(--neon) 63%,white)');
      root.style.setProperty('--gold','#e6cd95');
    }
    const src = current?.cover || imageFor(id);
    art.style.objectPosition=current?.cover ? focusOf(current)+'% center' : '';
    art.toggleAttribute('data-personal',Boolean(current?.cover));
    if (src !== art.src) art.src = src;
    const other = imageFor(id,true);
    if (other !== companionArt.src) companionArt.src = other;
    describe(id);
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
    caption.textContent=current?.name || allPresets.get(id);
    renderGlass();
    const panelStyle=document.querySelector('#lf-color');
    if (panelStyle) panelStyle.value=root.dataset.lantern==='custom'&&!current?.panel?'green':root.dataset.lantern;
    document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue('--night').trim();
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    document.dispatchEvent(new CustomEvent('caw:theme'));
    if (!remember) return;
    for (const link of companions) link.href = themeURL(link.href, id);
    try {
      localStorage.setItem(storageKey, JSON.stringify({active:id}));
    } catch { /* The URL and links carry the choice when storage is unavailable. */ }
  }
  const id=allPresets.has(requested)?requested:saved;
  select(id || 'vale', Boolean(id));
  field('preview').src=art.src;
}
