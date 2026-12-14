'use strict';

// A single display loop follows whichever entrance or chapter is visible.
// Artwork itself is never sampled or copied. Every overlay is drawn locally.
(() => {
  const root = document.documentElement;
  const hero = document.querySelector('.scene');
  if (!hero || !window.IntersectionObserver || !window.ResizeObserver) return;
  const guide = document.body.classList.contains('docs');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const preview = new URL(location.href).searchParams.get('hunters-moon') === '1';
  // First full moon following the Harvest Moon. UTC instants from
  // https://aa.usno.navy.mil/data/MoonPhases, compared on the visitor's local day.
  const moons = [
    '2026-10-26T04:12Z', '2027-10-15T13:47Z', '2028-11-02T09:17Z',
    '2029-10-22T09:27Z', '2030-10-11T10:47Z', '2031-10-30T07:32Z',
    '2032-10-18T18:58Z', '2033-10-08T10:58Z', '2034-10-27T12:42Z',
    '2035-10-17T02:35Z', '2036-11-04T00:44Z', '2037-10-24T04:36Z'
  ].map(s => new Date(s));
  const isMoonDay = () => {
    const today = new Date().toDateString();
    return preview || moons.some(m => m.toDateString() === today);
  };
  const tau = Math.PI * 2;
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = (t, start, end) => {
    const x = clamp((t-start)/(end-start));
    return x*x*(3-2*x);
  };
  const canvas = document.createElement('canvas');
  canvas.className = 'motion-sky';
  canvas.setAttribute('aria-hidden','true');
  const g = canvas.getContext('2d');
  if (!g) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'motion-toggle';
  const glow = (x,y,r,color,strength) => {
    const fade = g.createRadialGradient(x,y,0,x,y,r);
    fade.addColorStop(0,color);
    fade.addColorStop(1,color + '00');
    g.save();
    g.globalAlpha *= clamp(strength);
    g.fillStyle = fade;
    g.fillRect(x-r,y-r,r*2,r*2);
    g.restore();
  };
  function line(points, color, width) {
    g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function shape(points,color) {
    g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  // Feet independently land on measured tread centres in the public and guide paintings.
  const stairs = guide ? [
    [1004,407],[997,396],[986,387],[981,377],[966,363],[957,353],[944,345],
    [931,334],[921,324],[913,315],[901,305],[887,296],[875,287],[863,278],[848,274],[835,273]
  ] : [
    [620,406],[639,390],[646,377],[659,364],[682,350],[694,341],[709,331],
    [718,321],[724,312],[734,303],[745,295],[752,286],[762,279],[773,271],
    [782,264],[790,258],[798,253],[805,249],[812,246],[819,243]
  ];
  function step(n) {
    const i = Math.max(0,Math.min(Math.floor(n),stairs.length-2));
    return stairs[i].map((v,k)=>v+(stairs[i+1][k]-v)*clamp(n-i));
  }
  function visitor(x,y,unit,stride,atDesk,t) {
    g.save();
    g.translate(x,y);
    g.scale((guide?-1:1)*unit,unit);
    g.lineCap='round';
    g.lineJoin='round';
    if(!atDesk) {
      g.fillStyle='#060b0fc9';
      g.beginPath(); g.ellipse(-5,0,17,2.7,0,0,tau); g.fill();
      for (let leg=0;leg<=1;leg++) {
        const phase=(stride+leg)%2, lift=Math.sin(Math.PI*Math.min(1,phase));
        const foot=step(Math.floor((stride+leg)/2)*2-leg-1+2*ease(phase,0,1));
        const dx=(foot[0]-x)/(unit*(guide?-1:1))+(leg?2:-2);
        const dy=(foot[1]-y)/unit-6*lift;
        line([[0,-25],[dx*.5+4+lift*5,dy*.5-12],[dx,dy-2],[dx+5,dy-1]],leg?'#091316':'#020607',5);
      }
    }
    // Broken feather tips trail the raised shoulder. The same mask is seen in profile indoors.
    const flutter = Math.sin(t*4)*3;
    shape([[-3,-47],[7,-45],[9,-33],[4,-25],[8,-14],[-4,-20],[-12,-11],[-11,-19],
      [-23+flutter,-10],[-19,-19],[-29+flutter,-14],[-22,-24],[-27+flutter,-23],
      [-17,-30],[-14,-39]],'#050b11');
    shape([[-2,-45],[6,-43],[0,-31],[-19+flutter,-20],[-12,-30],[-22,-26],[-9,-40]],'#17232a');
    line([[-24+flutter,-16],[-15,-28],[-11,-39],[-3,-46]],'#89ad9d',.9);
    g.save();
    g.translate(4,-48+Math.sin(t*3)*.65);
    g.rotate(atDesk ? .19+.1*Math.sin(t*2):-.16);
    shape([[-9,6],[-7,-2],[-11,-4],[-5,-5],[-8,-9],[0,-7],[5,-8],[9,-4],[16,0],
      [21,6],[14,3],[9,3],[5,8]],'#03070b');
    line([[-8,-8],[-2,-6],[5,-7],[10,-3],[16,0]],'#93b2a1',.9);
    glow(6,-2,6,'#6effbd',.65);
    line([[4,-2.5],[8,-2]],'#afffda',1.8);
    g.restore();
    const swing = atDesk ? .8*Math.sin(t*11) : 7*Math.sin(stride*Math.PI);
    line([[3,-39],[9,-28],atDesk?[23,-29+swing]:[9+swing,-19]],'#03070a',4.8);
    if(atDesk) line([[12,-29],[22,-30+swing]],'#5ba799',.8);
    g.restore();
  }
  function hunt(t) {
    const cycle=t%28;
    if(cycle>24) return;
    const stride=clamp((cycle-.5)/8.4)*(stairs.length-1);
    const [x,y]=step(stride);
    if(cycle<9.55) {
      const u=1.14-.53*stride/(stairs.length-1);
      const glitch=(cycle>2.1 && cycle<2.39) || (cycle>5.2 && cycle<5.5) || cycle>8.85;
      g.save();
      g.globalAlpha=ease(cycle,0,1)*(1-ease(cycle,8.9,9.55));
      const shift=glitch?Math.round(Math.sin(38*t)*4):0;
      visitor(x+shift,y-2*Math.abs(Math.sin(stride*Math.PI)),u,stride,false,t);
      if(glitch) {
        for(let i=0;i<8;i++) {
          g.fillStyle=i%2?'#67ffc598':'#01100fba';
          g.fillRect(x-14+6*Math.sin(i+t*27),y-4-((i*15+t*65)%51)*u,8+i*2,1.2);
        }
      }
      g.restore();
    }
    if(cycle<9) return;
    // Switch from a distant figure to its silhouette behind the mullions.
    const left=guide?807:936, top=guide?112:151;
    g.save(); g.translate(left,top);
    g.globalAlpha=ease(cycle,9,10)*(1-ease(cycle,22,24));
    glow(36,39,48,'#3eeabb',.56);
    g.beginPath();g.rect(0,5,64,53);g.clip();
    g.fillStyle='#62cba849';g.fillRect(0,0,64,58);
    if(guide) { g.translate(64,0); g.scale(-1,1); }
    visitor(15+Math.sin(t*2)*.55,66,.84,0,true,t);
    g.fillStyle='#0a1518';
    g.fillRect(1,44,64,16);
    g.fillRect(35,20,24,19);
    g.fillRect(46,39,3,6);
    g.fillStyle='#4affccab';
    g.fillRect(35,21,2,17);
    for(let i=0;i<4;i++) {
      g.fillStyle='#69f6c4b0';
      g.fillRect(39,23+i*4,4+(Math.floor(t*4)+i*7)%12,1);
    }
    glow(34,30,14,'#73ffbc',.26+.12*Math.sin(t*7));
    g.fillStyle='#1b1715d4';
    for(const dx of [0,18,40,62]) g.fillRect(dx,1,2,60);
    g.fillRect(0,32,64,1.6);
    g.restore();
  }

  // Artwork coordinates match the uncropped image. Track object-fit:cover on resize.
  function illuminate(t, pulse) {
    g.save();
    g.translate(paint.x,paint.y);
    g.scale(paint.zoom,paint.zoom);
    if (theme==='vale') {
      const [mx,my] = guide ? [1074,58] : [849,95];
      glow(mx,my,126,'#c7ffe6',.09+.05*Math.cos(t*.75)+pulse*.33);
      for (const [x,y] of guide ? [[816,275],[924,363],[982,320],[869,248]] : [[604,251],[934,295],[837,202]]) {
        glow(x,y,31,'#ffc86d',.22+.18*Math.sin(t*4+x)+.07*Math.cos(t*7-y));
      }
      if (moon) hunt(t);
    }
    if (theme==='xubu') {
      const eyes=guide?[[1690,231],[1781,202]]:[[1618,158]];
      if (!guide) glow(1153,145,200,'#c3ffbc',.12+.07*Math.sin(t));
      const darkness=clamp(ease(sinceTap,0,.7)-ease(sinceTap,1.6,2.6));
      if(darkness>0) {
        g.fillStyle='rgba(0,0,0,' + darkness*.94 + ')';
        g.fillRect(0,0,2172,724);
      }
      for (const [x,y] of eyes) {
        glow(x,y,53,'#44ff82',.39+.13*Math.sin(t*2)+pulse*.3);
        glow(x,y,17,'#a0ffd5',.55+.08*Math.cos(t*3));
        if(darkness>0) {
          g.save();g.translate(x,y);g.rotate(-.28);
          g.globalAlpha=darkness;
          shape([[-18,-2],[-4,-6],[12,-4],[19,1],[2,4],[-9,3]],'#e4fff2');
          g.restore();
        }
        for(let i=0;i<3;i++) {
          g.save();
          g.translate(x,y);
          g.globalAlpha=.18+.23*pulse;
          g.beginPath(); g.moveTo(8,0);
          for(let n=1;n<=25;n++) {
            g.lineTo(8+n*5,Math.sin(i*1.8+n*.48-t*3)*n*.56-n*(i*.9+.45));
          }
          g.lineWidth=1.15; g.strokeStyle='#bcffce';g.stroke();
          g.restore();
        }
      }
    }
    g.restore();
  }

  const particles = Array.from({length:44},(_,i)=>({
    dx:Math.random(),dy:Math.random(),phase:i*2.4,scale:.35+Math.random()*.78
  }));
  function weather(t) {
    const pulse=Math.max(0,1-sinceTap/2.6);
    if (stage===hero) illuminate(t,pulse);
    g.save();
    g.globalCompositeOperation='screen';
    if (presence>.01) glow(px,py,Math.min(w*.22,154),ink,presence*.15);
    for (const [i,p] of particles.entries()) {
      const f=p.phase+t*(.52+p.scale);
      let x=((p.dx+t*.016*p.scale)%1)*w+Math.sin(f)*16;
      let y=((p.dy+t*.038*p.scale)%1)*h;
      if(!['shiba','dream','hunter','punk'].includes(theme)) y=h-y;
      const radius=clamp(1-Math.hypot(x-px,y-py)/190)*presence;
      x+=(x-px)*radius;
      y+=(y-py)*radius;
      g.save();
      g.translate(x,y);
      g.globalAlpha=clamp((.4+.31*Math.sin(f)+radius*.5)*p.scale)*Math.min(1,Math.min(y,h-y)/35);
      g.fillStyle=i%3?ink:'#ffedbf';
      if(theme==='shiba' || theme==='dream' || theme==='hunter') {
        g.rotate(Math.sin(f)*1.7);
        g.scale(p.scale,Math.abs(Math.sin(f))*p.scale);
        g.beginPath();g.moveTo(-4,-1);g.quadraticCurveTo(1,-5,4,0);g.quadraticCurveTo(-1,4,-4,-1);g.fill();
      } else if(theme==='punk' || theme==='cipher') {
        if(i%2) g.fillStyle=theme==='punk'?'#6df8ff':'#d1fffc';
        g.fillRect(0,0,1.7,p.scale*7);
      } else {
        if (i%4===0) glow(0,0,7*p.scale,ink,.8);
        g.beginPath();g.arc(0,0,1.28*p.scale,0,tau);g.fill();
      }
      g.restore();
    }
    // A wake of flying birds responds to tap, mouse and keyboard activation.
    if (pulse && !(stage===hero && theme==='xubu')) {
      for (let i=0;i<7;i++) {
        const k=sinceTap-i*.064;
        if(k<=0)continue;
        g.save();
        const x=tapX+(tapX>w*.67?-1:1)*w*(k*.21+.04*Math.sin(i)*k);
        const y=tapY-h*(.16+.1*Math.cos(i*4))*k-6*Math.sin(i+k*3);
        const wing=Math.sin(k*14+i)*6-2;
        g.translate(x,y);g.scale(pulse+.55,pulse+.55);
        g.globalAlpha=clamp(k*5)*pulse;
        g.fillStyle='#060913';g.strokeStyle=ink;g.lineWidth=.75;
        g.beginPath();g.moveTo(-11,wing);
        g.quadraticCurveTo(-4,wing*.8,0,0);g.quadraticCurveTo(4,wing*.8,11,wing);
        g.quadraticCurveTo(7,wing+3,2,2);g.lineTo(0,5);g.lineTo(-2,2);
        g.quadraticCurveTo(-7,wing+3,-11,wing);g.fill();g.stroke();
        g.restore();
      }
    }
    g.restore();
  }

  let stage, host, art, paint, theme, ink, w=0, h=0, animation=0, visible=false;
  let elapsed=0, last=0, sinceTap=Infinity, px=0, py=0, presence=0, tapX=0, tapY=0;
  let moon=false, dayCheck=-1;
  const paused=()=>root.hasAttribute('data-motion-paused');
  function disabled() {
    return root.hasAttribute('data-reading') || reduced.matches ||
      stage===hero && art.hasAttribute('data-personal');
  }
  function loop(now) {
    animation=0;
    const dt=last?Math.min((now-last)/1000,.09):0;
    if(dt>.029 || !last) {
      last=now;
      elapsed+=dt;
      presence=Math.max(0,presence-dt*.65);
      sinceTap+=dt;
      if (dayCheck!==Math.floor(elapsed/30)) {
        const wasMoon=moon;
        moon=theme==='vale' && stage===hero && isMoonDay();
        canvas.toggleAttribute('data-hunters-moon',moon);
        if(moon && !wasMoon)elapsed=0;
        dayCheck=Math.floor(elapsed/30);
      }
      g.clearRect(0,0,w,h);
      weather(elapsed);
    }
    animation=requestAnimationFrame(loop);
  }
  function sync() {
    cancelAnimationFrame(animation);
    last=0;
    const custom=stage===hero && art.hasAttribute('data-personal');
    if(!stage || reduced.matches || root.hasAttribute('data-reading') ||
        (custom && (!root.dataset.motion || root.dataset.motion==='off'))) {
      toggle.remove();
      canvas.remove();
      return;
    }
    if(toggle.parentElement!==host) host.append(toggle);
    toggle.title=paused()?'Resume banner motion':'Pause banner motion';
    toggle.setAttribute('aria-label',toggle.title);
    if(custom) { canvas.remove(); return; }
    if(canvas.parentElement!==stage) stage.append(canvas);
    if(!paused() && visible && !document.hidden && !document.querySelector('dialog[open]') && w && h)
      animation=requestAnimationFrame(loop);
  }
  function resize() {
    if(!stage) return;
    const box=stage.getBoundingClientRect();
    w=box.width; h=box.height;
    if(!w || !h) return sync();
    const dpi=Math.min(2,window.devicePixelRatio||1,2400/w);
    canvas.width=Math.round(w*dpi); canvas.height=Math.round(h*dpi);
    g.setTransform(dpi,0,0,dpi,0,0);
    if(stage===hero) {
      const r=art.getBoundingClientRect();
      const [x,y]=getComputedStyle(art).objectPosition.split(' ').map(n=>parseFloat(n)/100);
      const zoom=Math.max(r.width/(art.naturalWidth||1),r.height/(art.naturalHeight||1));
      paint={zoom,x:r.left-box.left+(r.width-art.naturalWidth*zoom)*x,
        y:r.top-box.top+(r.height-art.naturalHeight*zoom)*y};
    }
    sync();
  }
  const onScreen = new IntersectionObserver(entries=>{
    for(const e of entries) if(e.target===stage) visible=e.isIntersecting;
    sync();
  });
  const sizes=new ResizeObserver(resize);
  function activate(frame) {
    onScreen.disconnect();
    sizes.disconnect();
    stage=frame;
    host=stage.parentElement;
    art=stage.querySelector('img');
    visible=false;
    elapsed=0; dayCheck=-1; sinceTap=Infinity; presence=0;
    theme=root.dataset.theme;
    ink=getComputedStyle(root).getPropertyValue('--neon').trim();
    if (!/^#[0-9a-f]{6}$/i.test(ink)) ink='#79ffad';
    onScreen.observe(stage);
    sizes.observe(stage);
    if(stage===hero) sizes.observe(art);
    resize();
  }
  function point(e) {
    if(!visible || paused() || disabled() || !host.contains(e.target) ||
      e.target.closest('a,button,input,select,textarea')) return;
    const box=stage.getBoundingClientRect();
    px=e.clientX-box.left;py=e.clientY-box.top;
    if(px<0 || py<0 || px>w || py>h) return;
    presence=1;
    if(e.type==='click') summon(px,py);
  }
  function summon(x,y) {
    tapX=x; tapY=y; sinceTap=0;
    if(moon) elapsed=0;
    if(stage.dataset.face) {
      stage.classList.remove('is-awake');
      void stage.offsetWidth;
      stage.classList.add('is-awake');
    }
  }
  toggle.addEventListener('click',()=>{
    root.toggleAttribute('data-motion-paused');
    if(!paused()) summon(.77*w,.5*h);
    sync();
  });
  document.addEventListener('pointermove',point,{passive:true});
  document.addEventListener('click',point);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  document.addEventListener('caw:banner',event=>activate(event.detail));
  const current=()=>document.querySelector('.reader:not([hidden]) .reader-banner .reader-art') || hero;
  window.addEventListener('hashchange',()=>{if(stage!==current())activate(current())});
  document.addEventListener('caw:theme',()=>activate(current()));
  hero.querySelector('img').addEventListener('load',()=>{if(stage===hero)resize()});
  new MutationObserver(()=>activate(current())).observe(root,{attributes:true,attributeFilter:['data-theme','data-reading','data-custom-banner']});
  const dialogs=new MutationObserver(sync);
  for(const dialog of document.querySelectorAll('dialog')) dialogs.observe(dialog,{attributes:true,attributeFilter:['open']});
  activate(current());
})();
