'use strict';

// One flight cycle and two materials are painted once per opening. No external
// imagery or per-bird canvas allocation in the animation loop.
(() => {
  const screen = document.querySelector('#caw-intro');
  const canvas = screen.querySelector('canvas');
  const replay = document.querySelector('#replay-intro');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  if (!ctx || !screen.showModal || !window.Path2D) return;

  const TAU = 2 * Math.PI;
  const size = 640;
  const half = size / 2;
  const random = Math.random;
  const clamp = n => Math.max(0, Math.min(1, n));
  function ease(t, from, to) {
    const n = clamp((t - from) / (to - from));
    return n * n * (3 - 2 * n);
  }
  function layer(width = size) {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = width;
    return sheet.getContext('2d');
  }
  function ring(g, radius, stroke, width) {
    g.beginPath();
    g.arc(half, half, radius, 0, TAU);
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
  function emblem() {
    const bird = new Path2D('M-360 -304L-141 -284Q-80 -280 -40 -329L-69 -442Q0 -452 69 -442L40 -329Q80 -280 141 -284L360 -304L242 -141L152 -132Q94 -126 43 -164L0 -62L-43 -164Q-94 -126 -152 -132L-242 -141Z');
    const seal = new Path2D();
    for (let i = 0; i < 3; i++) {
      seal.addPath(bird, new DOMMatrix().translate(half, half).scale(.5).rotate(120 * i));
    }
    // Match the r=552, stroke-width=45 circle in mark.svg at the same scale.
    seal.moveTo(half + 287.25, half);
    seal.arc(half, half, 287.25, 0, TAU);
    seal.moveTo(half + 264.75, half);
    seal.arc(half, half, 264.75, TAU, 0, true);
    return seal;
  }

  // Interpolated noise at multiple scales for mineral veins and the moving ash front.
  function noiseField(n) {
    const field = new Float32Array(n * n);
    for (let cells = 5, amp = 1; cells <= n; cells *= 2, amp *= .64) {
      const stride = cells + 1;
      const grid = Float32Array.from({length:stride ** 2}, () => random() - .5);
      for (let y = 0; y < n; y++) {
        const v = y * cells / n, dy = ease(v % 1, 0, 1);
        for (let x = 0; x < n; x++) {
          const u = x * cells / n, dx = ease(u % 1, 0, 1);
          const k = Math.floor(v) * stride + Math.floor(u);
          const a = grid[k] * (1 - dx) + grid[k + 1] * dx;
          const b = grid[k + stride] * (1 - dx) + grid[k + stride + 1] * dx;
          field[y * n + x] += amp * (a + (b - a) * dy);
        }
      }
    }
    return field;
  }

  function digital(seal, ink) {
    const g = layer();
    const shine = g.createLinearGradient(0, 75, 95, size);
    for (const [offset, color] of [[0,'#fff'],[.2,ink],[.46,ink+'77'],[.64,ink],[1,ink+'90']]) {
      shine.addColorStop(offset, color);
    }
    g.fillStyle = shine;
    g.shadowColor = ink;
    g.shadowBlur = 24;
    g.fill(seal);
    g.shadowBlur = 0;
    g.save();
    g.clip(seal);
    g.fillStyle = '#01091655';
    for (let y = 0; y < size; y += 4) g.fillRect(0, y, size, 1.3);
    // Tiny data tracks and solder points follow the threefold symmetry.
    g.translate(half, half);
    for (let i = 0; i < 3; i++) {
      for (let j = -22; j <= 22; j++) {
        const x = j * 9, y = -40 - random() * 120;
        const kink = Math.sign(x) * 33;
        g.beginPath();
        g.moveTo(x, -290);
        g.lineTo(x, y - 56);
        g.lineTo(x + kink, y - 23);
        g.lineTo(x + kink, y);
        g.lineWidth = 2;
        g.strokeStyle = j % 4 ? '#03101b77' : '#feffffcc';
        g.stroke();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x + kink, y, 2.6, 0, TAU);
        g.fill();
      }
      g.rotate(TAU / 3);
    }
    g.restore();
    g.strokeStyle = '#f5ffff';
    g.lineWidth = 1.7;
    g.stroke(seal);
    ring(g, 296, ink + '8a', .8);
    ring(g, 255, ink + '70', .8);
    return g.canvas;
  }

  function tablet(seal, ink) {
    const g = layer();
    const field = noiseField(size);
    const rock = g.createImageData(size, size);
    for (let i = 0; i < field.length; i++) {
      const x = i % size - half, y = Math.floor(i / size) - half;
      const r = Math.sqrt(x*x + y*y);
      const grain = field[i];
      const light = 131 - .11 * x - .14 * y + 45 * grain + 68 * (random() - .5);
      const vein = Math.abs(grain + .09 * Math.sin(y / 35));
      const value = light - 60 * (1 - ease(vein, 0, .024)) - 52 * ease(r, 284, 300);
      rock.data[4*i] = value * .88;
      rock.data[4*i+1] = value * .95;
      rock.data[4*i+2] = value;
      rock.data[4*i+3] = 255 * clamp(300 - r + 9 * grain);
    }
    g.putImageData(rock, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    // Rows of cut wedges, with a lip of reflected light below each incision.
    const cuts = new Path2D();
    for (let y = 36; y < 600; y += 26) {
      for (let x = 32; x < 610; x += 26) {
        for (let j = 0; j < 3; j++) {
          const a = x + 7*j, b = y + random() * 3;
          cuts.moveTo(a, b);
          cuts.lineTo(a + 7, b + 1);
          cuts.lineTo(a + 4, b + 5);
          cuts.lineTo(a + 3, b + (random() > .4 ? 17 : 8));
          cuts.closePath();
        }
        if (random() > .4) {
          cuts.moveTo(x, y+10);
          cuts.lineTo(x, y+16);
          cuts.lineTo(x+21, y+13);
          cuts.closePath();
        }
      }
    }
    g.translate(0, 1.6);
    g.fillStyle = '#fff1cf77';
    g.fill(cuts);
    g.translate(0, -1.6);
    g.fillStyle = '#27191288';
    g.fill(cuts);
    ring(g, 293, '#11172499', 3);
    ring(g, 295, '#fff3d9b0', 1);
    // Deep relief: lit lower bevel, dark interior, upper lip in shadow.
    g.translate(3, 5);
    g.fillStyle = '#fff4d9be';
    g.fill(seal);
    g.translate(-3,-5);
    g.fillStyle = '#0f0b0adb';
    g.fill(seal);
    g.strokeStyle = '#2c2218';
    g.lineWidth = 2;
    g.stroke(seal);
    g.save();
    g.clip(seal);
    g.translate(3,5);
    g.strokeStyle = '#000a';
    g.lineWidth = 8;
    g.stroke(seal);
    g.restore();
    g.strokeStyle = ink + '80';
    g.lineWidth = 1;
    g.stroke(seal);
    for (let j = 0; j < 11; j++) {
      g.save();
      g.translate(half, half);
      g.rotate(j * TAU / 11 + random() * .3);
      g.beginPath();
      g.moveTo(0, -300);
      const depth = 45 + random() * 170;
      for (let k = 0; k < depth; k += 5) g.lineTo(10 * Math.sin(k / 16) + random() * 11, k - 300);
      g.lineWidth = 1 + random() * 2;
      g.strokeStyle = '#120d09ae';
      g.stroke();
      g.translate(2, 0);
      g.lineWidth = 1;
      g.strokeStyle = '#fff4df88';
      g.stroke();
      g.restore();
    }
    return g.canvas;
  }

  // The mask sweeps across both materials and then breaks up into turbulent smoke.
  function transitionMask() {
    const n = 192, g = layer(n), field = noiseField(n);
    const image = g.createImageData(n, n);
    return (progress, ash) => {
      for (let i = 0; i < field.length; i++) {
        const row = i / field.length;
        const front = ash ? row + .53 * field[i] : 1 - row + .16 * field[i];
        image.data[4*i+3] = 255 * clamp((front + .38 - 1.8 * progress) * (ash ? 6 : 32));
      }
      g.putImageData(image, 0, 0);
      return g.canvas;
    };
  }

  function plume(ink) {
    const n = 144, g = layer(n);
    const f = noiseField(n);
    const cloud = g.createImageData(n, n);
    const rgb = ink.slice(1).match(/../g).map(v => parseInt(v, 16));
    for (let i = 0; i < f.length; i++) {
      const x = (i % n) / n - .5, y = i / (n*n) - .5;
      const r = Math.sqrt(x*x + y*y);
      const curl = Math.sin(16 * r + 4.5 * f[i] + Math.atan2(y,x) * 2);
      const density = (1 - ease(r, .06, .5)) * (.5 + .32 * curl + .3 * f[i]);
      for (let c = 0; c < 3; c++) cloud.data[4*i+c] = rgb[c] * .5 + 97 + 45 * f[i];
      cloud.data[4*i+3] = 210 * density;
    }
    g.putImageData(cloud, 0, 0);
    return g.canvas;
  }

  // View looking down the back of a crow. During the return stroke the wrist
  // bends and the primaries sweep towards the tail, trailing the upper wing.
  function wingbeat(phase, ink) {
    const g = layer(192);
    g.translate(96,96);
    const beat = Math.sin(phase), fold = .5 - .5 * Math.cos(phase);
    const wrist = 44 - 21 * fold;
    const sweep = 18 * Math.sin(phase - .45) + 32 * fold;
    const body = '#050710';
    for (const side of [-1,1]) {
      g.save();
      g.scale(side,1);
      // Five long, separated primaries and the shorter trailing vanes.
      for (let k = 9; k >= 0; k--) {
        const span = (46 - (k-1.5)**2 * .79) * (1 - .54 * fold);
        const x = wrist + span, y = -28 + k * 6.8 + sweep;
        g.beginPath();
        g.moveTo(wrist-12, -12 + sweep * .46);
        g.quadraticCurveTo(x-13, y-3-k*.6, x, y);
        g.quadraticCurveTo(x-8, y+6, wrist-19, 12+sweep*.46);
        g.fillStyle = body;
        g.fill();
        g.strokeStyle = ink + (k<3 ? '77' : '27');
        g.lineWidth = 1.2;
        g.stroke();
      }
      // Inner flight feathers stay extended as the wrist folds in.
      g.beginPath();
      g.moveTo(4,-11);
      g.quadraticCurveTo(20,-20,wrist,-20+sweep*.46);
      g.lineTo(wrist+12,-15+sweep*.46);
      for (let k=0; k<6; k++) {
        const x = 5+(wrist-1)*(1-k/6);
        const y = 30-2*k+sweep*.47;
        g.lineTo(x+6,y-10);
        g.lineTo(x,y);
        g.lineTo(x-3,y-6);
      }
      g.lineTo(3,12);
      g.closePath();
      g.fillStyle=body;
      g.fill();
      g.beginPath();
      g.moveTo(5,-11);
      g.quadraticCurveTo(20,-20,wrist,-20+sweep*.46);
      g.strokeStyle = ink+'ac';
      g.lineWidth = 1.65;
      g.stroke();
      g.beginPath();
      g.moveTo(8,-4);
      g.quadraticCurveTo(19,-12,wrist,-11+sweep*.5);
      g.lineTo(wrist+6,1+sweep*.55);
      g.quadraticCurveTo(19,-4,7,10);
      g.fillStyle='#1b2331';
      g.fill();
      g.strokeStyle = ink+'44';
      g.stroke();
      g.restore();
    }
    g.translate(0,2*beat);
    g.fillStyle=body;
    g.strokeStyle=ink+'69';
    g.lineWidth=1.2;
    g.beginPath();
    g.moveTo(-6,12);
    g.lineTo(-15,43);
    g.lineTo(-10,43);
    g.lineTo(-10,47);
    g.lineTo(-5,47);
    g.lineTo(-5,49);
    g.lineTo(4,49);
    g.lineTo(4,47);
    g.lineTo(10,47);
    g.lineTo(10,44);
    g.lineTo(15,43);
    g.lineTo(6,12);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(4,-55);
    g.quadraticCurveTo(5,-49,5,-39);
    g.quadraticCurveTo(13,-34,9,-22);
    g.bezierCurveTo(15,-6,19,16,0,31);
    g.bezierCurveTo(-16,20,-14,-6,-8,-22);
    g.quadraticCurveTo(-11,-34,-3,-40);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle=ink;
    g.fillRect(-7,-33,3,2);
    g.fillRect(5,-33,3,2);
    g.beginPath();
    g.moveTo(-5,-22);
    g.quadraticCurveTo(-15,2,-2,19);
    g.quadraticCurveTo(-9,2,-5,-22);
    g.fillStyle=ink+'55';
    g.fill();
    return g.canvas;
  }

  // Sample the exact paths from the seal, including the three rotated birds.
  // A different starting bearing and distance for each crow keep the flock
  // curved but coherent. Positions in the seal stay fixed on viewport changes.
  function murmuration(seal, ink) {
    const sprites = Array.from({length:24}, (_,i)=>wingbeat(i*TAU/24,ink));
    const flock = [];
    function place(x,y) {
      const bearing = Math.atan2(y,x) + .66 * (random()-.5);
      const depth = random();
      flock.push({x,y,bearing,depth,span:59+165*depth**4,beat:random(),
        arrival:1.14+depth*.26+random()*.24, run:1.07+random()*.66});
    }
    const stencil=layer();
    for(let y=-220; y<230; y+=17) {
      for(let x=-220; x<230; x+=17) {
        const u=x+random()*11, v=y+random()*11;
        if(stencil.isPointInPath(seal,half+u,half+v)) place(u,v);
      }
    }
    for(let i=0; i<104; i++) place(276*Math.cos(i*TAU/104),276*Math.sin(i*TAU/104));
    flock.sort((a,b)=>a.depth-b.depth);

    return (t,w,h)=>{
      // Distances from the centre to each viewport edge in seal coordinates.
      const rx=w/2, ry=h/2;
      for(const bird of flock) {
        const {x,y,bearing,arrival,run,beat,span,depth}=bird;
        const remaining=(arrival-t)/run;
        if(remaining>1.24) continue;
        const r=Math.max(0,remaining);
        const a=bearing+.82*r;
        const cos=Math.cos(a), sin=Math.sin(a);
        const dist=r**1.32;
        const dx=rx*dist*cos, dy=ry*dist*sin;
        // Derivative of the arc aligns the beak with the flight path.
        const direction=Math.atan2(-ry*(1.32*sin + .82*r*cos),-rx*(1.32*cos-.82*r*sin));
        const frame=Math.floor((t*(2.4+beat)+beat)*sprites.length)%sprites.length;
        const width=36+(span-36)*Math.min(1,dist);
        ctx.save();
        ctx.translate(x+dx,y+dy);
        ctx.rotate(direction+Math.PI/2);
        ctx.globalAlpha=(.86+.14*depth)*(1-ease(t,1.55+beat*.12,1.9+beat*.12));
        ctx.drawImage(sprites[frame],-width/2,-width/2,width,width);
        ctx.restore();
      }
    };
  }

  function sequence(ink) {
    const seal = emblem();
    const fly = murmuration(seal,ink);
    const hologram = digital(seal, ink);
    const stone = tablet(seal, ink);
    const mask = transitionMask(), blend = layer();
    const clouds = [plume(ink), plume(ink), plume(ink)];
    // Composite once. Repainting seven viewport-sized translucent clouds
    // per frame can overwhelm software-rendered browsers.
    const mist=layer(512);
    for(let i=0; i<7; i++){
      const angle=i*TAU/7;
      mist.drawImage(clouds[i%3],121+Math.sin(angle)*149,121+Math.cos(angle)*149,270,270);
    }
    const motes = Array.from({length:490}, (_, i) => {
      const a = random() * TAU, r = Math.sqrt(random()) * 285;
      return {x:r * Math.cos(a), y:r * Math.sin(a), a, speed:random(), index:i};
    });
    const haze = layer(320);
    const glow = haze.createRadialGradient(160,160,0,160,160,160);
    glow.addColorStop(0, '#ecfffe');
    glow.addColorStop(.1, ink + 'cf');
    glow.addColorStop(.38, ink + '81');
    glow.addColorStop(.62, ink + '29');
    glow.addColorStop(1, ink + '00');
    haze.fillStyle = glow;
    haze.fillRect(0, 0, 320, 320);

    return t => {
      const w = screen.clientWidth, h = screen.clientHeight;
      const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(1620000 / (w*h)));
      const width = Math.round(w * dpr), height = Math.round(h * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const start = ease(t, 1.45, 1.97);
      const solid = ease(t, 2.2, 2.83);
      const ash = ease(t, 2.96, 4.17);
      const reveal = ease(t, 3.66, 4.87);
      const phase = t < .82 ? 'flock' : t < 2.44 ? 'digital' : t < 3.22 ? 'stone' : 'smoke';
      if (screen.dataset.phase !== phase) screen.dataset.phase = phase;

      ctx.resetTransform();
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = 1 - reveal;
      ctx.fillStyle = '#010307';
      ctx.fillRect(0, 0, width, height);
      ctx.translate(width / 2, height / 2);
      const scale = Math.min(width * .94, height * .78) / size;
      ctx.scale(scale, scale);
      const vw=width/scale, vh=height/scale;
      ctx.globalAlpha = (.48+.49*ease(t,0,.54)-.67*start) * (1 - reveal);
      ctx.drawImage(haze.canvas, -677,-677,1354,1354);

      // Mist behind the silhouettes drifts through the full screen, including
      // both ends of a portrait phone and the sides of a wide monitor.
      if (t<3.9) {
        ctx.globalAlpha=(.26-.18*start)*(1-ease(t,2.9,3.9));
        ctx.drawImage(mist.canvas,-vw*.6+14*t,-vh*.6-16*t,vw*1.2,vh*1.2);
      }

      ctx.save();
      const push = 1 + .018 * solid;
      ctx.scale(push,push);
      ctx.globalAlpha = start;
      if (solid < 1) ctx.drawImage(hologram, -half, -half);
      if (solid > 0 && ash < 1) {
        blend.globalCompositeOperation = 'copy';
        blend.drawImage(stone, 0, 0);
        if (solid < 1 || ash > 0) {
          blend.globalCompositeOperation = ash > 0 ? 'destination-in' : 'destination-out';
          blend.drawImage(mask(ash || solid, ash > 0), 0, 0, size, size);
        }
        ctx.drawImage(blend.canvas, -half, -half);
      }
      ctx.restore();

      if (t<2.02) fly(t,vw,vh);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = ink;
      for (const {x,y,a,speed,index} of motes) {
        const age = clamp((t - 2.94 - (y + 290) / 875 - speed * .32) / 1.16);
        const flicker = Math.sin(a + 3 * t);
        const spread = 1 + speed * 2 * (1 - start);
        const drift = Math.sin(a + age * 4) * 140 * age;
        const dx = x * spread + drift + x * age * .42;
        const dy = y * spread - age * (90 + speed * 320);
        if (index < 48 && age > 0 && age < 1) {
          const diameter = 60 + age * (240 + speed * 310);
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(a + age * flicker);
          ctx.globalAlpha = .32 * Math.sin(age * Math.PI) * (1 - reveal);
          ctx.drawImage(clouds[index % 3], -diameter/2, -diameter/2, diameter, diameter);
          ctx.restore();
        }
        ctx.globalAlpha = (1 - reveal) * (.36 + .25 * flicker);
        ctx.fillRect(vw*x/480, vh*y/480 - 27*t*speed, 1.1 + speed, 1.1 + speed);
        ctx.globalAlpha = (1 - solid) * (.28+.54*speed+.18*flicker) + .85 * Math.sin(age * Math.PI);
        ctx.fillRect(dx, dy, speed * 2 + 1, age ? 2 : 2 + 4*(1-start));
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };
  }

  // Three voices at the reveal, the change to stone and the first wisps of ash.
  // Mish7913's hooded crow, recorded outdoors (CC0). Keep the recording
  // on this origin. Begin with sound enabled, subject to browser autoplay.
  const sound = screen.querySelector('#intro-audio');
  const muteKey = 'caw-intro-muted';
  const track = new URL('hooded-crow.mp3', document.currentScript.src).href;
  let player = null, muted = false, blocked = false, valley = null;
  // Use only one copy of the field recording. Two quiet, progressively
  // darker reflections return from opposite sides of the valley. When Web
  // Audio is unavailable, the recording retains its own outdoor reflections.
  function echoes(current) {
    if (current !== player || !window.AudioContext) return;
    let room;
    try {
      room = new window.AudioContext();
      if (room.state !== 'running') {
        room.close().catch(()=>{});
        return;
      }
      const returns = [[.29,.21,2600,-.65],[.56,.105,1550,.56]].map(([time,level,hz,side])=>{
        const delay=room.createDelay(), tone=room.createBiquadFilter();
        const gain=room.createGain(), pan=room.createStereoPanner();
        delay.delayTime.value=time;
        tone.frequency.value=hz;
        gain.gain.value=level;
        pan.pan.value=side;
        delay.connect(tone).connect(gain).connect(pan).connect(room.destination);
        return delay;
      });
      const source=room.createMediaElementSource(current);
      source.connect(room.destination);
      for (const delay of returns) source.connect(delay);
      valley=room;
    } catch {
      if (room) room.close().catch(()=>{});
    }
  }
  try { muted = localStorage.getItem(muteKey) === '1'; } catch {}
  function soundState() {
    sound.hidden = !window.Audio;
    const live = !muted && !blocked;
    const label = live ? 'Mute' : 'Sound on';
    sound.textContent = label;
    sound.title = (blocked ? 'Play crow calls' : label) + ' (M)';
    sound.setAttribute('aria-label',sound.title);
    sound.setAttribute('aria-pressed', String(live));
  }
  function silence() {
    const current = player;
    player = null;
    if (current) current.pause();
    if (valley) valley.close().catch(()=>{});
    valley=null;
    blocked = false;
    soundState();
  }
  function startSound() {
    soundState();
    if (sound.hidden || muted || !screen.open || player) return;
    const current = player = new window.Audio(track);
    blocked = false;
    soundState();
    const unavailable = () => {
      if (current !== player) return;
      silence();
      blocked = true;
      soundState();
    };
    current.onerror = unavailable;
    current.play().then(()=>echoes(current),unavailable);
  }
  sound.onclick = () => {
    muted = !blocked && !muted;
    try { localStorage.setItem(muteKey, muted ? '1' : '0'); } catch {}
    if (muted) silence();
    else startSound();
  };
  screen.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'm' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      sound.click();
    }
  });
  // When automatic sound is unavailable, the first tap on the artwork can
  // start playback. Never start on an exit, a remembered mute or a later page.
  canvas.addEventListener('click', () => { if (blocked && !muted) startSound(); });

  let frame, timer;
  function stop() {
    silence();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (screen.open) screen.close();
    delete screen.dataset.phase;
    canvas.width = canvas.height = 1;
  }
  function play() {
    if (screen.open) return;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--neon').trim();
    const ink = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#d3e4ff';
    const draw = sequence(ink);
    screen.showModal();
    const start = performance.now();
    timer = setTimeout(stop, 6000);
    function animate(now) {
      // The first frame timestamp can precede the dialog opening within
      // the very same paint. Keep wingbeat indices non-negative.
      const seconds = Math.max(0, now - start) / 1000;
      if (seconds >= 4.9) return stop();
      draw(seconds);
      frame = requestAnimationFrame(animate);
    }
    animate(start);
    startSound();
  }
  screen.querySelector('#skip-intro').onclick = stop;
  screen.addEventListener('cancel', stop);
  window.addEventListener('hashchange', stop);
  window.addEventListener('pagehide', stop);
  reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
  replay.onclick = play;
  replay.hidden = false;
  document.body.dataset.introReady = '';
  if (!location.hash && !reduced.matches && !document.documentElement.dataset.reading) play();
})();
