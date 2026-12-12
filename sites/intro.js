'use strict';

// All artwork is generated locally from the same three birds as mark.svg.
// Render the two materials once. Only the transition mask changes per frame.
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
      seal.addPath(bird, new DOMMatrix().translate(half, half).scale(.48).rotate(120 * i));
    }
    seal.moveTo(half + 276, half);
    seal.arc(half, half, 276, 0, TAU);
    seal.moveTo(half + 254, half);
    seal.arc(half, half, 254, TAU, 0, true);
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
    ring(g, 286, ink + '8a', 1);
    ring(g, 244, ink + '70', 1);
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
      const value = light - 60 * (1 - ease(vein, 0, .024)) - 52 * ease(r, 277, 291);
      rock.data[4*i] = value * 1.12;
      rock.data[4*i+1] = value;
      rock.data[4*i+2] = value * .84;
      rock.data[4*i+3] = 255 * clamp(293 - r + 9 * grain);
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
    ring(g, 282, '#24180d99', 3);
    ring(g, 284, '#fff3d9b0', 1);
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

  function sequence(ink) {
    const seal = emblem();
    const hologram = digital(seal, ink);
    const stone = tablet(seal, ink);
    const mask = transitionMask(), blend = layer();
    const clouds = [plume(ink), plume(ink), plume(ink)];
    const motes = Array.from({length:490}, (_, i) => {
      const a = random() * TAU, r = Math.sqrt(random()) * 285;
      return {x:r * Math.cos(a), y:r * Math.sin(a), a, speed:random(), index:i};
    });
    const haze = layer(320);
    const glow = haze.createRadialGradient(160,160,0,160,160,160);
    glow.addColorStop(0, ink + '10');
    glow.addColorStop(.46, ink + '31');
    glow.addColorStop(1, ink + '00');
    haze.fillStyle = glow;
    haze.fillRect(0, 0, 320, 320);

    return t => {
      const w = screen.clientWidth, h = screen.clientHeight;
      const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2300000 / (w*h)));
      const width = Math.round(w * dpr), height = Math.round(h * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const start = ease(t, -.18, .66);
      const solid = ease(t, 1.18, 2.24);
      const ash = ease(t, 2.65, 4.16);
      const reveal = ease(t, 3.42, 4.85);
      const phase = t < 1.92 ? 'digital' : t < 3.22 ? 'stone' : 'smoke';
      if (screen.dataset.phase !== phase) screen.dataset.phase = phase;

      ctx.resetTransform();
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = 1 - reveal;
      ctx.fillStyle = '#03060b';
      ctx.fillRect(0, 0, width, height);
      ctx.translate(width / 2, height / 2);
      const scale = Math.min(width * .93, height * .79, 770 * dpr) / size;
      ctx.scale(scale, scale);
      ctx.globalAlpha = start * (1 - reveal);
      ctx.drawImage(haze.canvas, -580,-580,1160,1160);

      // Fine rotating instrument scale around the digital seal.
      ctx.save();
      ctx.globalAlpha *= 1 - solid;
      ctx.rotate(t * .14);
      ctx.strokeStyle = ink + 'ab';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 180; i++) {
        ctx.rotate(TAU / 180);
        ctx.moveTo(0, 297);
        ctx.lineTo(0, i%15 === 0 ? 322 : i%5 === 0 ? 310 : 301);
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      const push = .89 + .11 * start + t * .006;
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

      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = ink;
      for (const {x,y,a,speed,index} of motes) {
        const age = clamp((t - 2.65 - (y + 290) / 875 - speed * .45) / 1.25);
        const flicker = Math.sin(a + 3 * t);
        const spread = 1 + speed * 3 * (1 - start);
        const drift = Math.sin(a + age * 4) * 140 * age;
        const dx = x * spread + drift + x * age * .42;
        const dy = y * spread - age * (90 + speed * 320);
        if (index < 84 && age > 0 && age < 1) {
          const diameter = 60 + age * (240 + speed * 310);
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate(a + age * flicker);
          ctx.globalAlpha = .31 * Math.sin(age * Math.PI) * (1 - reveal);
          ctx.drawImage(clouds[index % 3], -diameter/2, -diameter/2, diameter, diameter);
          ctx.restore();
        }
        ctx.globalAlpha = (1 - reveal) * (.36 + .25 * flicker);
        ctx.fillRect(4*x, 3*y - 27*t*speed, 1.1 + speed, 1.1 + speed);
        ctx.globalAlpha = (1 - solid) * (.42 + .32*flicker) + .85 * Math.sin(age * Math.PI);
        ctx.fillRect(dx, dy, speed * 3 + 1, age ? 2 : 2 + 14*(1-start));
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };
  }

  // Three voices at the reveal, the change to stone and the first wisps of ash.
  // Render only once audio is allowed. A rough pulse train drives two resonances
  // that shift as the beak opens, with air noise strongest at the edges.
  function calls(audio) {
    const rate = 24000;
    const track = audio.createBuffer(2, 4.8 * rate, rate);
    const left = track.getChannelData(0), right = track.getChannelData(1);
    function resonance(radius) {
      let last = 0, prior = 0;
      return (x, hz) => {
        const out = (1 - radius) * x + 2 * radius * Math.cos(TAU * hz / rate) * last - radius ** 2 * prior;
        prior = last;
        last = out;
        return out;
      };
    }
    function call(at, length, pitch, level, pan) {
      const throat = resonance(.94), beak = resonance(.91);
      let phase = 0, jitter = 0, reflection = 0;
      for (let i = 0; i < length * rate; i++) {
        const t = i / rate, u = t / length;
        const open = ease(u, 0, .18) * (1 - ease(u, .49, 1));
        const env = ease(u, 0, .085) * (1 - ease(u, .61, 1));
        jitter = jitter * .97 + .056 * (random() - .5);
        const flutter = Math.sin(TAU * (32 * t + 11 * t * t));
        phase += TAU * pitch / rate * (.89 + .21 * open - .12 * u + .035 * flutter + jitter);
        const pulse = (Math.tanh(5 * (Math.sin(phase) - .56)) + .35) * (1 + .52 * Math.sin(phase * .51));
        const breath = (random() - .5) * (1.2 - .4 * open);
        const voice = pulse * (.78 + .22 * flutter) + breath;
        const sample = level * env * (.49 * throat(voice, 970 + 160 * open) + beak(voice, 1820 + 230 * open));
        const k = Math.round(at * rate) + i;
        left[k] += sample * (1 - pan);
        right[k] += sample * (1 + pan);
        // The distant returns lose high frequencies and spread across the field.
        reflection += .27 * (sample - reflection);
        left[k + 4656] += .23 * reflection;
        right[k + 5352] += .21 * reflection;
        left[k + 10800] += .1 * reflection;
        right[k + 10344] += .12 * reflection;
        left[k + 17904] += .06 * reflection;
        right[k + 19128] += .05 * reflection;
      }
    }
    call(.22, .48, 536, .85, -.18);
    call(1.19, .57, 496, 1, -.09);
    call(2.81, .68, 447, .55, .29);
    let peak = .01;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    for (const channel of [left, right]) {
      for (let i = 0; i < channel.length; i++) channel[i] *= .18 / peak;
    }
    return track;
  }

  const sound = screen.querySelector('#intro-audio');
  const Audio = window.AudioContext || window.webkitAudioContext;
  const muteKey = 'caw-intro-muted';
  let audio, source, muted = false;
  try { muted = localStorage.getItem(muteKey) === '1'; } catch {}
  sound.setAttribute('aria-label', 'Intro sound');
  function soundState() {
    sound.hidden = !Audio || reduced.matches;
    sound.textContent = source ? 'Mute' : 'Sound on';
    sound.setAttribute('aria-pressed', String(Boolean(source)));
  }
  function silence() {
    if (audio) {
      audio.onstatechange = null;
      source?.stop();
      audio.close().catch(() => {});
      audio = source = null;
    }
    soundState();
  }
  function startSound(gesture) {
    soundState();
    if (sound.hidden || muted || !screen.open) return;
    try {
      const context = audio ||= new Audio();
      function playCalls() {
        if (context !== audio || context.state !== 'running' || source) return;
        try {
          const player = context.createBufferSource();
          player.buffer = calls(context);
          player.connect(context.destination);
          player.start();
          source = player;
          soundState();
        } catch { silence(); }
      }
      // Autoplay policy can keep this suspended until Sound on or Replay.
      context.onstatechange = playCalls;
      if (gesture && context.state === 'suspended') {
        context.resume().then(playCalls, () => { if (audio === context) silence(); });
      }
      playCalls();
    } catch { silence(); }
  }
  sound.onclick = () => {
    muted = Boolean(source);
    try { localStorage.setItem(muteKey, muted ? '1' : '0'); } catch {}
    if (muted) silence();
    else startSound(true);
  };

  let frame, timer;
  function stop() {
    silence();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (screen.open) screen.close();
    delete screen.dataset.phase;
    canvas.width = canvas.height = 1;
  }
  function play(gesture = false) {
    if (screen.open) return;
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--neon').trim();
    const draw = sequence(ink);
    screen.showModal();
    const start = performance.now();
    timer = setTimeout(stop, 6000);
    function animate(now) {
      const seconds = (now - start) / 1000;
      if (seconds >= 4.9) return stop();
      draw(seconds);
      frame = requestAnimationFrame(animate);
    }
    animate(start);
    startSound(gesture);
  }
  screen.querySelector('#skip-intro').onclick = stop;
  screen.addEventListener('cancel', stop);
  window.addEventListener('hashchange', stop);
  window.addEventListener('pagehide', stop);
  reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
  replay.onclick = () => play(true);
  replay.hidden = false;
  document.body.dataset.introReady = '';
  if (!location.hash && !reduced.matches) play();
})();
