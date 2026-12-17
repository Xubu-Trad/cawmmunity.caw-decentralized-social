  // One screen-edge ornament outside the scrolling content. Page coordinates
  // are never added here. The browser already positions fixed layers on scroll.
  document.body.append(frame);
  const glass=window.visualViewport;
  let frameJob=0, delayed=0, last='';
  function fitDisplay(){
    frameJob=0;
    const layout=document.documentElement;
    const cw=layout.clientWidth || innerWidth;
    const ch=layout.clientHeight || innerHeight;
    // At normal zoom trust the layout for width during rotation. The visible
    // height responds to Safari's collapsing chrome and the on-screen keyboard.
    const zoomed=glass && Math.abs(glass.scale-1)>.012;
    const width=zoomed ? Math.min(cw,glass.width) : cw;
    const rotate=glass && !zoomed && Math.abs(cw-glass.width)>3;
    const height=glass && !rotate ? Math.min(ch,glass.height) : ch;
    const x=zoomed ? Math.max(0,glass.offsetLeft) : 0;
    const y=glass && !rotate ? Math.max(0,glass.offsetTop) : 0;
    const values=[x,y,width,height].map(v=>Math.round(v*100)/100);
    if(width<1 || height<1 || values.join('/')===last)return;
    last=values.join('/');
    ['x','y','w','h'].forEach((axis,i)=>frame.style.setProperty('--display-'+axis,values[i]+'px'));
  }
  function fitSoon(){
    if (!frameJob) frameJob=requestAnimationFrame(fitDisplay);
  }
  function fitAgain(){
    fitSoon();
    clearTimeout(delayed);
    delayed=setTimeout(fitSoon,280);
  }
  fitDisplay();
  window.addEventListener('pageshow',fitAgain);
  window.addEventListener('resize',fitAgain,{passive:true});
  window.addEventListener('orientationchange',fitAgain,{passive:true});
  glass?.addEventListener('resize',fitAgain,{passive:true});
  glass?.addEventListener('scroll',fitSoon,{passive:true});
  if(window.ResizeObserver)new ResizeObserver(fitSoon).observe(document.documentElement);
