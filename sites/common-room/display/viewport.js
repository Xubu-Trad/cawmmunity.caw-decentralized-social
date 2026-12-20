  // At 1:1 the fixed containing block and dynamic viewport follow the
  // display as part of layout. Do not store a portrait width or height in
  // inline styles while waiting for an animation callback in landscape.
  let last = '';
  function fitDisplay(){
    const layout = document.documentElement;
    const w = layout.clientWidth || innerWidth, h = layout.clientHeight || innerHeight;
    const magnified = glass && Math.abs(glass.scale-1) > .012;
    const typing = document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
    const inset = glass && !magnified && Math.abs(w-glass.width)<3 &&
      (glass.offsetTop>0 || (typing && glass.height<h-2));
    const adjusted = glass && (magnified || inset) && glass.width>0 && glass.height>0;
    const current = adjusted ?
      [Math.max(0,glass.offsetLeft),Math.max(0,glass.offsetTop),
       Math.min(w,glass.width),Math.min(h,glass.height)].map(n=>Math.round(n*100)/100) : null;
    const key=current?.join('/') || '';
    if (key===last) return;
    last=key;
    for (const [i,axis] of ['x','y','w','h'].entries()){
      if (current) frame.style.setProperty('--display-'+axis,current[i]+'px');
      else frame.style.removeProperty('--display-'+axis);
    }
  }
  fitDisplay();
  for (const kind of ['pageshow','resize','orientationchange','focusin','focusout'])
    window.addEventListener(kind,fitDisplay,{passive:true});
  glass?.addEventListener('resize',fitDisplay,{passive:true});
  glass?.addEventListener('scroll',fitDisplay,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(fitDisplay).observe(document.documentElement);
