// Exercise the real synth and lifecycle with only the display and audio device stubbed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const intro = readFileSync(new URL('intro.js', import.meta.url), 'utf8')
  .replace('const draw = sequence(ink);', 'const draw = () => {};');

function visit({state = 'running', saved = new Map(), reduce = false, hash = ''} = {}) {
  const events = {}, devices = [], tracks = [];
  const listen = (event, handler) => { events[event] = handler; };
  const media = {matches:reduce, addEventListener:listen};
  const canvas = {getContext:() => ({})};
  const sound = {setAttribute(name, value) { this[name] = value; }};
  const skip = {}, replay = {};
  const dialog = {
    querySelector:selector => ({canvas, '#intro-audio':sound, '#skip-intro':skip})[selector],
    addEventListener:listen, open:false, dataset:{},
    showModal() { this.open = true; }, close() { this.open = false; }
  };
  class Device {
    constructor() { this.state = state; devices.push(this); }
    createBuffer(count, length, rate) {
      const channels = Array.from({length:count}, () => new Float32Array(length));
      return {rate, channels, getChannelData:i => channels[i]};
    }
    createBufferSource() {
      return {connect() {}, start() { tracks.push(this); }, stop() { this.stopped = true; }};
    }
    async close() { this.state = 'closed'; }
    async resume() {
      await Promise.resolve();
      if (this.state !== 'closed') this.state = 'running';
    }
  }
  runInNewContext(intro, {
    document:{querySelector:id => id === '#caw-intro' ? dialog : replay, body:{dataset:{}}},
    window:{Path2D:true, addEventListener:listen, AudioContext:state && Device},
    location:{hash}, matchMedia:() => media, performance:{now:() => 0},
    localStorage:{getItem:key => saved.get(key), setItem:(key, value) => saved.set(key, value)},
    getComputedStyle:() => ({getPropertyValue:() => '#aceace'}),
    requestAnimationFrame:fn => listen('frame', fn), cancelAnimationFrame() {},
    setTimeout:fn => listen('timeout', fn), clearTimeout() {}
  });
  return {sound, skip, replay, dialog, events, tracks, devices, media};
}

const page = visit();
const {rate, channels:[left, right]} = page.tracks[0].buffer;
assert.ok(left.length / rate <= 4.9);
function peak(samples, from, to) {
  return samples.subarray(Math.round(from * rate), Math.round(to * rate))
    .reduce((p, x) => Math.max(p, Math.abs(x)), 0);
}
for (const channel of [left, right]) {
  assert.ok(peak(channel, 0, 4.9) <= .181);
  for (const t of [.22, 1.19, 2.81]) assert.ok(peak(channel, t, t + .38) > .01);
  assert.ok(peak(channel, 3.7, 4.4) > .0001);
  assert.equal(peak(channel, 4.5, 4.9), 0);
}
assert.notDeepEqual(left, right);
page.events.frame(4899);
assert.equal(page.dialog.open, true);
page.events.frame(4900);
assert.equal(page.dialog.open, false);
assert.ok(page.tracks[0].stopped);
for (const exit of ['cancel', 'hashchange', 'pagehide', 'change', 'timeout']) {
  const p = visit();
  p.media.matches = true;
  p.events[exit]();
  assert.ok(p.tracks[0].stopped);
  assert.equal(p.devices[0].state, 'closed');
}

const saved = new Map();
const blocked = visit({state:'suspended', saved});
assert.equal(blocked.tracks.length, 0);
assert.equal(blocked.sound.textContent, 'Sound on');
blocked.sound.onclick();
await Promise.resolve();
blocked.devices[0].onstatechange();
assert.equal(blocked.tracks.length, 1);
assert.equal(blocked.sound.textContent, 'Mute');
blocked.sound.onclick();
assert.ok(blocked.tracks[0].stopped);
blocked.skip.onclick();
blocked.replay.onclick();
assert.equal(blocked.devices.length, 1);
const muted = visit({saved});
assert.equal(muted.devices.length, 0);
muted.sound.onclick();
assert.equal(muted.tracks.length, 1);
muted.skip.onclick();
assert.ok(muted.tracks[0].stopped);

const late = visit({state:'suspended'});
late.sound.onclick();
late.skip.onclick();
await Promise.resolve();
await Promise.resolve();
assert.equal(late.tracks.length, 0);
assert.equal(visit({hash:'#journal'}).devices.length, 0);
const quiet = visit({reduce:true});
assert.equal(quiet.dialog.open, false);
quiet.replay.onclick();
assert.equal(quiet.devices.length, 0);
assert.ok(quiet.sound.hidden);
assert.ok(visit({state:null}).sound.hidden);
console.log('PASS · intro calls, stereo echoes, level, timing, playback controls, opt-out and exits');
