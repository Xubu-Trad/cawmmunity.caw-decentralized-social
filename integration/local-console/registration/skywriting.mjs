// One third of the CAW emblem in the coordinate system of the supplied logo.
// A bird writes one 120-degree arc, banks inward, then outlines its own glyph.
export function createSkywriting(canvas,header,onFinish){
  const ctx=canvas.getContext('2d');
  const third=Math.PI*2/3, tip=Math.atan2(-304,-360);
  const outline='M-360 -304 L-141 -284 Q-80 -280 -40 -329 L-69 -442 Q0 -452 69 -442 '+
    'L40 -329 Q80 -280 141 -284 L360 -304 L242 -141 L152 -132 Q94 -126 43 -164 '+
    'L0 -62 L-43 -164 Q-94 -126 -152 -132 L-242 -141 Z';
  const limit=t=>Math.min(1,Math.max(0,t));
  function ease(t){
    t=limit(t);
    return t*t*(3-2*t);
  }
  const mix=(a,b,t)=>a+(b-a)*t;
  const arc=t=>[557*Math.cos(tip+third*(t-1)),557*Math.sin(tip+third*(t-1))];
  const rotate=([x,y],angle)=>[x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)];
  const glyph=new Path2D(outline);
  const ring=new Path2D();
  ring.arc(0,0,557,tip-third,tip);
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',outline);
  const length=path.getTotalLength();
  const contour=Array.from({length:321},(_,i)=>{
    const p=path.getPointAtLength(length*i/320);
    return [p.x,p.y];
  });
  function edge(t){
    const p=limit(t)*320,i=Math.min(319,Math.floor(p));
    return [mix(contour[i][0],contour[i+1][0],p-i),mix(contour[i][1],contour[i+1][1],p-i)];
  }

  // Fixed, repeatable eddies. No random jitter from frame to frame.
  let seed=731;
  const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  const mist=Array.from({length:462},(_,i)=>{
    const q=(Math.floor(i/3)+rand())/154;
    const rim=q<.33, u=rim?q/.33:(q-.33)/.67;
    const [x,y]=rotate(rim?arc(u):edge(u),i%3*third);
    return {x,y,born:rim?1.9+1.1*u:3.17+3.03*u,seed:rand(),size:rand(),speed:rand()};
  });
  const puff=document.createElement('canvas');
  puff.width=puff.height=48;
  const paint=puff.getContext('2d');
  let w,h,density,color,r,cx,cy,shade,frame=0,startTime;
  function resize(){
    w=canvas.clientWidth;
    h=canvas.clientHeight;
    if(!w||!h)return;
    density=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(w*density);
    canvas.height=Math.round(h*density);
    ctx.setTransform(density,0,0,density,0,0);
    cx=.607*w;cy=.5*h;
    r=Math.min(h*.36,w*.143,133);
    color=getComputedStyle(header).getPropertyValue('--light').trim()||'#39ff77';
    shade=ctx.createRadialGradient(cx,cy,r*.46,cx,cy,r*1.47);
    shade.addColorStop(0,'#020612b0');
    shade.addColorStop(1,'#02061200');
    const gradient=paint.createRadialGradient(24,24,0,24,24,24);
    gradient.addColorStop(0,color);
    gradient.addColorStop(.93,'transparent');
    paint.clearRect(0,0,48,48);
    paint.fillStyle=gradient;
    paint.fillRect(0,0,48,48);
  }

  function markPosition(i,t){
    let point;
    if(t<=3)point=arc(limit((t-1.9)/1.1));
    else if(t<3.17)point=arc(1).map((v,j)=>mix(v,contour[0][j],(t-3)/.17));
    else point=edge((t-3.17)/3.03);
    const [x,y]=rotate(point,i*third);
    return [cx+x*r/557,cy+y*r/557];
  }
  function curve(a,b,c,d,t){
    const s=1-t;
    return a.map((v,j)=>s*s*s*v+3*s*s*t*b[j]+3*s*t*t*c[j]+t*t*t*d[j]);
  }
  function route(i,t){
    if(t<1.9){
      const end=markPosition(i,1.9),angle=tip+(i-1)*third;
      const at=[end[0]+r*Math.sin(angle),end[1]-r*Math.cos(angle)];
      return curve([-w*.14,h*[.86,.12,.56][i]],[w*.28,h*[.36,.75,.02][i]],at,end,limit(t/1.9));
    }
    if(t<=6.2)return markPosition(i,t);
    const begin=markPosition(i,6.2);
    return curve(begin,[begin[0]+r*[-.45,.74,-.16][i],begin[1]+r*[-.71,.21,.57][i]],
      [w*.83,h*[.67,.81,.1][i]],[w*1.1,h*[.12,.48,.8][i]],limit((t-6.2)/1.17));
  }
  // Average nearby points to round the turns. The fine wake still draws
  // each exact corner while the bird takes a wider turn at the wing tips.
  function flight(i,t){
    let x=0,y=0;
    for(let k=-2;k<=2;k++){
      const p=route(i,t+k*.043);
      x+=p[0]*(3-Math.abs(k));y+=p[1]*(3-Math.abs(k));
    }
    return [x/9,y/9];
  }

  function stroke(path,width,alpha,ink){
    ctx.lineWidth=width;
    ctx.globalAlpha=alpha;
    ctx.strokeStyle=ink;
    ctx.stroke(path);
  }
  function seal(t){
    const a=ease((t-1.9)/.48)*(1-ease((t-7.5)/.98));
    if(!a)return;
    ctx.save();
    ctx.fillStyle=shade;ctx.globalAlpha=a;ctx.fillRect(cx-1.5*r,cy-1.5*r,3*r,3*r);
    ctx.translate(cx,cy);ctx.scale(r/557,r/557);
    ctx.lineJoin=ctx.lineCap='round';
    const unit=Math.max(1,72/r);
    function light(part,fraction,len){
      if(fraction<=0)return;
      ctx.setLineDash(fraction>=1?[]:[fraction*len,len*2]);
      stroke(part,44*unit,.085*a,color);
      stroke(part,23*unit,.27*a,color);
      stroke(part,10*unit,.92*a,color);
      stroke(part,4*unit,.94*a,'#f3ffff');
    }
    for(let i=0;i<3;i++){
      light(ring,(t-1.9)/1.1,557*third);
      if(t>5.9){
        ctx.fillStyle=color;
        ctx.globalAlpha=a*.56*ease((t-5.9)/.54);
        ctx.fill(glyph);
      }
      light(glyph,(t-3.17)/3.03,length);
      ctx.rotate(third);
    }
    ctx.restore();
  }

  function smoke(t){
    const release=limit((t-7.38)/2.32);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(const p of mist){
      if(t<p.born)continue;
      const age=t-p.born;
      const drift=limit((release-p.seed*.19)*1.24);
      const phase=p.y*.024+p.x*.012+t*1.55+p.seed*2.9;
      const sx=Math.sin(phase),sy=Math.cos(phase*.67);
      const x=cx+r*(p.x/557+.035*sx+(p.speed*.34+.24*sx+.15*Math.sin(3*phase))*drift);
      const y=cy+r*(p.y/557+.026*sy-(.52+1.22*p.speed+.15*sy)*drift);
      const spread=r*(.055+p.size*.113+drift*(.16+p.size*.23));
      ctx.globalAlpha=(.108+Math.max(0,1-age*2)*.39+.13*ease(release*5))*(1-ease(release));
      ctx.drawImage(puff,x-spread,y-spread*.82,2*spread,spread*1.64);
      if(p.size>.69){
        ctx.globalAlpha=(.34+.19*sx)*(1-release);
        ctx.fillStyle='#ddffff';
        ctx.fillRect(x,y,1.15,1.15);
      }
    }
    ctx.restore();
  }

  const body=new Path2D('M-35 -6 L-13 -4 Q-5 -11 8 -7 Q12 -13 20 -9 L23 -6 Q29 -5 36 -1 L24 0 Q21 7 11 6 Q5 11 -12 5 L-33 9 L-30 4 L-37 2 L-31 -1 Z');
  const circuit=new Path2D('M-29 -3 H-15 L-10 -7 H3 M-31 2 H-16 L-11 -3 H2 L8 -7 H12 M-28 6 H-17 L-11 1 H5 L8 -2 H13 M21 -4 L31 -2 M13 4 H4 L1 7');
  function wing(side,beat,flex){
    ctx.save();
    ctx.scale(1,side);
    const y=32+beat*12,x=-8-17*flex;
    const wrist=16+beat*4;
    const feathers=new Path2D();
    feathers.moveTo(-12,3);
    feathers.quadraticCurveTo(-16,wrist,-25,y-7);
    for(let j=0;j<5;j++){
      feathers.lineTo(x-18+j*5,y-4+j*2);
      feathers.lineTo(x-10+j*5,y-9+j*2);
    }
    feathers.quadraticCurveTo(13,wrist+7,10,wrist);
    feathers.lineTo(8,3);
    feathers.closePath();
    ctx.fillStyle='#031018';ctx.fill(feathers);
    stroke(feathers,1.9,.94,color);
    const wires=new Path2D();
    for(let j=0;j<3;j++){
      wires.moveTo(-10+j*5,4);
      wires.lineTo(-4+j*5,wrist-2);
      wires.lineTo(-4+j*5,wrist+2);
      wires.lineTo(x-10+j*6,y-5+j*2);
    }
    stroke(wires,1.45,.86,color);
    ctx.restore();
  }
  function bird(i,t){
    const [x,y]=flight(i,t),a=flight(i,t-.074),b=flight(i,t+.074);
    const size=Math.min(41,Math.max(15,h*.162),w*.07)*(1-.25*ease((t-1.3)/.7)+.25*ease((t-6.2)/.8));
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    if(x < -size || x>w+size)return;
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    // The oldest end of the trail evaporates first, independently of the mark.
    const wake=new Path2D();
    for(let j=15;j>=0;j--){
      const p=route(i,t-j*.021);
      if(j===15)wake.moveTo(...p);else wake.lineTo(...p);
    }
    wake.lineTo(x,y);
    const trail=ctx.createLinearGradient(...route(i,t-.315),x,y);
    trail.addColorStop(0,'transparent');trail.addColorStop(1,color);
    stroke(wake,size*.16,.23,trail);stroke(wake,size*.045,.93,trail);
    ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size/73,size/73);
    const cycle=t*18.6+.49*Math.sin(6*t)+i*.92;
    const glide=1-.8*ease((Math.sin(t*4.4+i)-.36)*2);
    const beat=Math.sin(cycle)*glide,flex=(1-Math.cos(cycle-.75))*glide*.5;
    wing(-1,beat,flex);
    wing(1,beat*.93,flex);
    ctx.globalAlpha=1;ctx.fillStyle='#02080e';ctx.fill(body);
    stroke(body,2.25,1,color);stroke(circuit,1.6,.89,color);
    ctx.beginPath();ctx.arc(18,-5,2.7,0,Math.PI*2);
    ctx.globalAlpha=1;ctx.fillStyle='#f7ffff';ctx.fill();
    ctx.restore();
  }

  function draw(now){
    startTime??=now;
    const t=(now-startTime)/1000;
    if(t>=9.7){stop();onFinish();return;}
    const phase=t<1.9?'approach':t<6.2?'trace':t<7.5?'crest':'smoke';
    if(canvas.dataset.phase!==phase)canvas.dataset.phase=phase;
    if(w&&h){
      ctx.clearRect(0,0,w,h);
      seal(t);
      if(t>=1.9)smoke(t);
      if(t<7.38)for(let i=0;i<3;i++)bird(i,t);
    }
    frame=requestAnimationFrame(draw);
  }
  const bounds=new ResizeObserver(resize),palette=new MutationObserver(resize);
  function stop(){
    cancelAnimationFrame(frame);
    bounds.disconnect();
    palette.disconnect();
    frame=0;
    if(w&&h)ctx.clearRect(0,0,w,h);
    canvas.hidden=true;
    delete canvas.dataset.phase;
  }
  function start(){
    stop();
    if(!ctx){onFinish();return;}
    canvas.hidden=false;
    startTime=undefined;
    resize();
    bounds.observe(canvas);
    palette.observe(document.documentElement,{attributes:true,attributeFilter:['style']});
    canvas.dataset.phase='approach';
    frame=requestAnimationFrame(draw);
  }
  return {start,stop};
}
