// Enhance the native disclosure only after the existing reader has mounted.
(() => {
  'use strict';
  const gate = document.getElementById('gate');
  const seal = gate?.querySelector('#seal');
  if (!seal) return;
  const root = document.documentElement;
  const ui = window.cawLanguage;
  const trigger = seal.querySelector('summary');
  const links = [...seal.querySelectorAll('nav a')];
  function close(restore=false) {
    if (!seal.open) return;
    seal.open = false;
    if (restore) trigger.focus({preventScroll:true});
  }
  function label() {
    trigger.dataset.access = seal.open ? 'seal.close' : 'seal.open';
    trigger.setAttribute('aria-label',ui.message(trigger.dataset.access));
  }
  seal.addEventListener('toggle',label);
  seal.addEventListener('keydown',e=>{
    if (e.key === 'Escape' && seal.open) {
      e.preventDefault();
      close(true);
    } else if (['ArrowUp','ArrowDown','Home','End'].includes(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      seal.open = true;
      const index=links.indexOf(e.target.closest('a'));
      const i=e.key==='Home'?0:e.key==='End'?links.length-1:
        e.key==='ArrowDown'?(index+1)%links.length:(index<=0?links.length:index)-1;
      links[i].focus();
    }
  });
  for(const type of ['focusin','pointerdown']){
    document.addEventListener(type,e=>{ if(!seal.contains(e.target))close(); });
  }
  seal.addEventListener('click',e=>{if(e.target.closest('a'))close()});
  addEventListener('hashchange',()=>close());
  addEventListener('pagehide',()=>close());

  const plain = gate.querySelector('#plain-toggle');
  const view = document.querySelector('#reading-mode');
  function updateView() {
    const bare = root.hasAttribute('data-reading');
    ui.bind(plain,bare?'seal.art':'seal.plain');
    plain.title=ui.message(bare?'home.art':'home.dark');
  }
  if (view) {
    plain.hidden=false;
    plain.addEventListener('click',()=>{
      view.value=root.hasAttribute('data-reading')?'art':'dark';
      view.dispatchEvent(new Event('change',{bubbles:true}));
      updateView();
    });
    new MutationObserver(updateView).observe(root,{attributes:true,attributeFilter:['data-reading']});
    updateView();
  }
  document.addEventListener('caw:language',()=>{label();if(view)updateView()});

  // The frame is a screen-edge ornament. The four corners reuse one small
  // drawing. No raster mask, canvas loop or pointer capture is needed.
  const frame = document.createElement('div');
  frame.id='folio-frame';
  frame.setAttribute('aria-hidden','true');
  frame.innerHTML=`<svg class="plate" viewBox="0 0 148 148" fill="none">
    <defs>
      <linearGradient id="gilt" x2=".65" y2=".7">
        <stop stop-color="#80512b"/><stop offset=".17" stop-color="#ffe9a9"/>
        <stop offset=".36" stop-color="#ac8042"/><stop offset=".62" stop-color="#fff4c7"/>
        <stop offset="1" stop-color="#918060"/>
      </linearGradient>
      <radialGradient id="quartz" cx=".33" cy=".24" r=".83">
        <stop stop-color="#fff"/><stop offset=".13" stop-color="currentColor"/>
        <stop offset=".64" stop-color="#101e20"/><stop offset=".82" stop-color="#273536"/>
        <stop offset="1" stop-color="#ffefcc"/>
      </radialGradient>
      <g id="braid" stroke="url(#gilt)" stroke-width="1">
        <path d="M1 39V1H142M12 33V9H79C87 9 89 16 84 19C80 22 75 18 77 14C80 10 83 14 82 16"/>
        <path d="M6 57V6H60C76 6 78 22 67 23C56 24 57 7 71 12C84 17 89 6 98 6H129"/>
        <path d="M18 34Q27 19 43 18C55 18 55 30 48 30C41 30 42 22 46 24M23 36Q36 33 36 23C36 14 27 10 22 14C16 19 20 27 26 24C31 22 27 17 25 19"/>
        <path d="M33 10C48 25 57 4 70 8M96 7C105 16 112 3 119 7C110 8 104 21 96 7Z" fill="url(#gilt)"/>
        <path d="M53 15Q48 8 40 11Q47 15 53 15ZM111 11l9-2 7 2-7 1Z" fill="url(#gilt)"/>
        <circle cx="91" cy="11" r="1.4" fill="#ffe7ac"/><circle cx="133" cy="6" r="1.4" fill="#e8c386"/>
      </g>
      <g id="frond" stroke="url(#gilt)" stroke-width="1">
        <path d="M2 72V2H145M9 8C31 29 59 16 84 13Q104 9 128 18"/>
        <path fill="url(#gilt)" d="M11 9Q30 3 36 16Q26 17 11 9M29 20Q41 29 57 17Q47 15 29 20M44 16Q63 15 74 7Q61 5 44 16M66 18Q76 26 91 14Q76 14 66 18M88 11Q105 9 117 5Q101 3 88 11M112 15Q122 24 137 21Q125 16 112 15"/>
      </g>
      <g id="spire" stroke="currentColor">
        <path d="M144 2H2V144M110 6H60L33 33L6 63V140M71 6Q27 12 26 24Q23 31 17 27T20 17Q24 15 25 21M35 11Q13 11 11 36"/>
        <path d="M97 9L59 11L43 22Q67 13 97 9M40 26L32 37L21 40Z" fill="currentColor"/>
        <circle cx="22" cy="23" r="15"/><circle cx="90" cy="6" r="2"/>
      </g>
      <g id="folio-engraving">
        <g display="none" id="folio-knot"><use href="#braid"/><use href="#braid" transform="matrix(0 1 1 0 0 0)"/>
          <circle cx="12" cy="12" r="8" fill="#070d0f" stroke="url(#gilt)"/><circle cx="12" cy="12" r="6" fill="url(#quartz)"/>
          <path d="M21 21C40 33 35 44 49 49C44 35 33 40 21 21" stroke="url(#gilt)"/>
        </g>
        <g display="none" id="folio-leaf"><use href="#frond"/><use href="#frond" transform="matrix(0 1 1 0 0 0)"/></g>
        <g display="none" id="folio-arch"><use href="#spire"/><use href="#spire" transform="matrix(0 1 1 0 0 0)"/></g>
      </g>
    </defs>
    <use href="#folio-engraving"/>
  </svg>`+'<svg class="plate" viewBox="0 0 148 148" fill="none"><use href="#folio-engraving"/></svg>'.repeat(3);
  const key='caw.border.v1', styles=['orb','laurel','arch','none'];
  const box=document.createElement('fieldset');
  box.className='borders';
  box.append(ui.bind(document.createElement('legend'),'seal.frame'));
  function apply(style) {
    root.dataset.frame=style;
    for (const [slug,name] of [['orb','knot'],['laurel','leaf'],['arch','arch']]) {
      frame.querySelector('#folio-'+name).setAttribute('display',style===slug?'inline':'none');
    }
    for(const b of box.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===style));
  }
  for (const style of styles) {
    const b=ui.bind(document.createElement('button'),'seal.'+style);
    b.type='button';b.value=style;
    b.addEventListener('click',()=>{
      apply(style);
      try{localStorage.setItem(key,style)}catch{ /* Session-only choice. */ }
    });
    box.append(b);
  }
  const picker=document.querySelector('.theme-picker');
  if (picker) picker.querySelector('#preset-heading')?.before(box);
  let saved;
  try{saved=localStorage.getItem(key)}catch{}
  apply(styles.includes(saved)?saved:'orb');
  document.body.append(frame);
})();
