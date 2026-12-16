// Explore belongs to the illustration until a reader explicitly pins it.
// All coordinates are local preferences. Never put them in links or requests.
(() => {
  'use strict';
  const root = document.documentElement;
  const gate = document.querySelector('#gate');
  const seal = gate?.querySelector('#seal');
  const main = document.querySelector('#main');
  const ui = window.cawLanguage;
  const texts = __PLACEMENT_TEXT__;
  if (!seal || !main || !ui) return;
  const handle = seal.querySelector('summary');
  const menu = seal.querySelector('nav');
  const tools = document.createElement('div');
  tools.className = 'pin-tools';
  function button(parent, name) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = name;
    parent.append(b);
    return b;
  }
  const move = button(tools,'pin-move');
  const reset = button(tools,'pin-reset');
  menu.append(tools);
  const glass = document.createElement('dialog');
  glass.id = 'place-seal';
  glass.setAttribute('aria-labelledby','place-hint');
  const help = document.createElement('div');
  const hint = document.createElement('p');
  hint.id = 'place-hint';
  hint.tabIndex = -1;
  help.append(hint);
  const finish = button(help,'pin-finish');
  const cancel = button(help,'pin-cancel');
  glass.append(help);
  document.body.append(glass);

  const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
  const px = n => Math.round(n)+'px';
  const point = p => Array.isArray(p) && p.length === 2 &&
    p.every(n => Number.isFinite(n) && n>=0 && n<=1);
  const memory = new Map();
  let current = '', pin = null, preview = null, grab = null, art, nextFrame = 0;
  let ignoreClick = 0;
  const pref = () => 'caw.explore.v1.'+(root.dataset.theme || 'vale');
  function choose() {
    if (current === pref()) return;
    current = pref();
    let stored = memory.get(current);
    if (stored === undefined) {
      try { stored=JSON.parse(localStorage.getItem(current)); } catch {}
    }
    pin = point(stored) ? stored : null;
  }
  function keep(p) {
    pin = p;
    memory.set(current,p);
    try {
      if (p) localStorage.setItem(current,JSON.stringify(p));
      else localStorage.removeItem(current);
    } catch { /* Reader has disabled persistence. */ }
  }
  function labels() {
    const [m,r,h] = texts[root.lang] || texts.en;
    move.textContent=finish.textContent=m;
    reset.textContent=r;
    hint.textContent=h;
    cancel.textContent=ui.message('lf.cancel');
    handle.title=ui.message('seal.menu')+' · '+m;
  }
  function box() {
    const v = window.visualViewport;
    // Some mobile engines retain portrait visualViewport metrics for the first
    // frames of a rotation. Intersect both rectangles before fitting the menu.
    const left=Math.max(0,v?.offsetLeft || 0), top=Math.max(0,v?.offsetTop || 0);
    const right=left+Math.min(innerWidth,root.clientWidth,v?.width || innerWidth);
    const bottom=top+Math.min(innerHeight,v?.height || innerHeight);
    const style=getComputedStyle(seal);
    // On WebKit the rectangle can already be relative to the visual
    // viewport. CSS insets still use the layout viewport.
    const rect=seal.getBoundingClientRect();
    const dx=style.position==='fixed'?Math.round(rect.left-parseFloat(style.left))||0:0;
    const dy=style.position==='fixed'?Math.round(rect.top-parseFloat(style.top))||0:0;
    const pad=d=>parseFloat(style.getPropertyValue('--edge-'+d))||0;
    return {dx,dy,left:left+dx+18+pad('left'), top:top+dy+21+pad('top'),
      right:right+dx-18-pad('right'),bottom:bottom+dy-18-pad('bottom')};
  }
  function toPoint(x,y) {
    const b=box(), w=handle.offsetWidth, h=handle.offsetHeight;
    return [clamp((x-b.left)/Math.max(1,b.right-b.left-w),0,1),
            clamp((y-b.top)/Math.max(1,b.bottom-b.top-h),0,1)];
  }
  function alignMenu() {
    if (!seal.open || !seal.hasAttribute('data-place-mode')) return;
    const b=box(), a=handle.getBoundingClientRect();
    const spaceX=Math.max(a.left-b.left,b.right-a.right)-16;
    const spaceY=Math.max(a.top-b.top,b.bottom-a.bottom)-16;
    const side=spaceY<301 && spaceX>=204;
    const width=Math.min(320,side?spaceX:b.right-b.left);
    const height=side?b.bottom-b.top:Math.max(88,spaceY);
    menu.style.setProperty('--list-w',px(width));
    menu.style.setProperty('--list-h',px(height));
    const size=menu.offsetHeight;
    const x=side?(a.left-b.left>b.right-a.right?a.left-width-16:a.right+16):
      clamp(a.left+(a.width-width)/2,b.left,b.right-width);
    const y=side?clamp(a.top+(a.height-size)/2,b.top,b.bottom-size):
      (a.top-b.top>b.bottom-a.bottom?a.top-size-16:a.bottom+16);
    menu.style.setProperty('--list-x',px(x-a.left));
    menu.style.setProperty('--list-y',px(clamp(y,b.top,b.bottom-size)-a.top));
  }
  function position() {
    if (!art || root.hasAttribute('data-reading') || !art.isConnected || !art.offsetHeight) {
      delete seal.dataset.placeMode;
      tools.hidden=true;
      return;
    }
    choose();
    tools.hidden=false;
    const p=preview||pin;
    seal.dataset.placeMode = p?'fixed':'art';
    const b=box();
    const w=handle.offsetWidth, h=handle.offsetHeight;
    const scene=art.getBoundingClientRect(), origin=gate.getBoundingClientRect();
    const side=clamp(scene.width*.041,22,72);
    const gap=clamp(scene.height*.055,32,52);
    const x=p ? b.left-b.dx+p[0]*Math.max(0,b.right-b.left-w) :
      Math.max(scene.left+18,Math.min(b.right,scene.right-side)-w)-origin.left;
    const y=p ? b.top-b.dy+p[1]*Math.max(0,b.bottom-b.top-h) :
      Math.max(scene.top+15,scene.bottom-gap-h)-origin.top;
    seal.style.setProperty('--pin-x',px(x));
    seal.style.setProperty('--pin-y',px(y));
    root.style.setProperty('--seal-room',px(w+side+19));
    reset.disabled = !pin;
    alignMenu();
  }
  function schedule() {
    if (!nextFrame) nextFrame=requestAnimationFrame(()=>{nextFrame=0;position()});
  }
  function stop(save,focus=true) {
    if (save && point(preview)) keep(preview);
    preview=null;
    grab=null;
    delete seal.dataset.moving;
    if (glass.open) glass.close();
    position();
    if (focus) handle.focus({preventScroll:true});
  }
  function attach() {
    const next = main.classList.contains('reading') ? null : main.querySelector('.hero .scene,.mast .scene');
    if (art!==next || pref()!==current || root.hasAttribute('data-reading')) {
      if (grab||glass.open) stop(false,false);
      if (art) resize?.unobserve(art);
      art=next;
      if (art) resize?.observe(art);
    }
    position();
  }

  // A tap remains a native disclosure. Claim the pointer only after real movement.
  handle.addEventListener('pointerdown',e=>{
    if (!seal.hasAttribute('data-place-mode') || !e.isPrimary || e.button!==0 || glass.open) return;
    ignoreClick=0;
    const a=handle.getBoundingClientRect();
    grab={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-a.left,dy:e.clientY-a.top,
      threshold:e.pointerType==='mouse'?5:10};
  });
  addEventListener('pointermove',e=>{
    if (!grab || e.pointerId!==grab.id) return;
    if (!preview) {
      if (Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<grab.threshold) return;
      seal.open=false;
      handle.setPointerCapture(e.pointerId);
      seal.dataset.moving='';
    }
    preview=toPoint(e.clientX-grab.dx,e.clientY-grab.dy);
    schedule();
  },{passive:true});
  addEventListener('pointerup',e=>{
    if (!grab || e.pointerId!==grab.id) return;
    if (!preview) {grab=null;return}
    preview=toPoint(e.clientX-grab.dx,e.clientY-grab.dy);
    ignoreClick=performance.now()+650;
    stop(true);
  });
  function interrupt(e) {
    if (grab && (e.pointerId===undefined || e.pointerId===grab.id)) stop(false,false);
  }
  addEventListener('pointercancel',interrupt);
  addEventListener('blur',interrupt);
  handle.addEventListener('lostpointercapture',interrupt);
  handle.addEventListener('click',e=>{
    if (e.detail && performance.now()<ignoreClick) {e.preventDefault();e.stopPropagation()}
  },true);
  handle.addEventListener('contextmenu',e=>{if(grab)e.preventDefault()});
  move.addEventListener('click',()=>{
    const a=handle.getBoundingClientRect();
    seal.open=false;
    preview=toPoint(a.left,a.top);
    seal.dataset.moving='';
    glass.toggleAttribute('data-low',a.top<innerHeight*.45);
    glass.showModal();
    hint.focus({preventScroll:true});
    position();
  });
  reset.addEventListener('click',()=>{
    seal.open=false;
    keep(null);
    stop(false);
    if (handle.getBoundingClientRect().bottom<0 || handle.getBoundingClientRect().top>innerHeight)
      handle.scrollIntoView({block:'center',behavior:'instant'});
  });
  glass.addEventListener('click',e=>{
    if (e.target!==glass) return;
    preview=toPoint(e.clientX-handle.offsetWidth/2,e.clientY-handle.offsetHeight/2);
    stop(true);
  });
  glass.addEventListener('cancel',e=>{e.preventDefault();stop(false)});
  cancel.addEventListener('click',()=>stop(false));
  finish.addEventListener('click',()=>stop(true));
  glass.addEventListener('keydown',e=>{
    if (e.key==='Enter' && e.target===hint) {e.preventDefault();stop(true);return}
    const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
    if (!dir || e.metaKey || e.altKey || e.ctrlKey) return;
    e.preventDefault();
    const a=handle.getBoundingClientRect(), step=e.shiftKey?1:16;
    preview=toPoint(a.left+dir[0]*step,a.top+dir[1]*step);
    position();
  });
  const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  resize?.observe(root);
  resize?.observe(gate);
  resize?.observe(handle);
  const changes=new MutationObserver(attach);
  changes.observe(main,{attributes:true,attributeFilter:['class'],childList:true});
  changes.observe(root,{attributes:true,attributeFilter:['data-theme','data-reading']});
  addEventListener('resize',schedule);
  addEventListener('orientationchange',schedule);
  const orientation=matchMedia('(orientation:landscape)');
  orientation.addEventListener?.('change',schedule);
  window.visualViewport?.addEventListener('resize',schedule);
  window.visualViewport?.addEventListener('scroll',schedule);
  addEventListener('scroll',()=>{if(seal.open)schedule()},{passive:true});
  seal.addEventListener('toggle',position);
  addEventListener('pageshow',attach);
  addEventListener('pagehide',()=>{if(grab||glass.open)stop(false,false)});
  document.addEventListener('caw:language',()=>{labels();attach()});
  addEventListener('hashchange',attach);
  labels();
  attach();
})();
