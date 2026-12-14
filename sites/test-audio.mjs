// Stub the browser's media device while exercising real playback and mute controls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const intro = readFileSync(new URL('intro.js', import.meta.url), 'utf8')
  .replace('const draw = sequence(ink);', 'const draw = () => {};');

function visit({saved=new Map(),blocked=false,hash='',reduce=false,reading,AudioContext}={}){
  const events = {}, tracks = [];
  const listen = (type, handler) => events[type] = handler;
  const media = {matches:reduce,addEventListener:listen};
  const sound = {setAttribute(name,value){this[name]=value;},click(){this.onclick();}};
  const canvas={getContext:()=>({}),addEventListener:listen};
  const skip={},replay={};
  const dialog={open:false,dataset:{},addEventListener:listen,
    querySelector:selector=>({canvas,'#intro-audio':sound,'#skip-intro':skip})[selector],
    showModal(){this.open=true;},close(){this.open=false;}};
  class Recording {
    constructor(url){ assert.equal(url,'https://example.test/assets/hooded-crow.mp3'); tracks.push(this); }
    play(){return blocked && tracks.length===1 ? Promise.reject(Error('Autoplay blocked')) : Promise.resolve();}
    pause(){this.paused=true;}
  }
  runInNewContext(intro,{
    document:{documentElement:{dataset:{reading}},querySelector:id => id === '#caw-intro' ? dialog : replay,body:{dataset:{}},
      currentScript:{src:'https://example.test/assets/intro.js'}},
    window:{Path2D:true,addEventListener:listen,Audio:Recording,AudioContext},URL,
    location:{hash},matchMedia:()=>media,performance:{now:()=>0},
    localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},
    getComputedStyle:()=>({getPropertyValue:()=>'#aceace'}),
    requestAnimationFrame:fn=>listen('frame',fn),cancelAnimationFrame(){},
    setTimeout:fn=>listen('timeout',fn),clearTimeout(){}
  });
  return {events,tracks,skip,replay,sound,dialog,media};
}

const recording = readFileSync(new URL('hooded-crow.mp3',import.meta.url));
assert.ok(recording.length>40000 && recording.subarray(0,3).toString()==='ID3');
const page=visit();
assert.equal(page.tracks.length,1);
page.events.frame(4899);
assert.equal(page.dialog.open,true);
page.events.frame(4900);
assert.equal(page.dialog.open,false);
assert.ok(page.tracks[0].paused);
for (const exit of ['cancel','hashchange','pagehide','change','timeout']){
  const p=visit();
  p.media.matches=true;
  p.events[exit]();
  assert.ok(p.tracks[0].paused && !p.dialog.open);
}
const saved=new Map();
const p=visit({saved,blocked:true});
await Promise.resolve();
assert.equal(p.sound['aria-pressed'],'false');
p.events.click();
assert.equal(p.tracks.length,2);
assert.equal(p.sound['aria-pressed'],'true');
p.events.keydown({key:'M',preventDefault(){}});
assert.ok(p.tracks[1].paused);
p.skip.onclick();
p.replay.onclick();
assert.equal(p.tracks.length,2);
const quiet=visit({saved});
quiet.events.click();
assert.equal(quiet.tracks.length,0);
quiet.sound.click();
assert.equal(quiet.tracks.length,1);
quiet.skip.onclick();
assert.ok(quiet.tracks[0].paused);
assert.equal(visit({saved}).tracks.length,1);
assert.equal(visit({reading:'light'}).tracks.length,0);
assert.equal(visit({reduce:true}).tracks.length,0);
assert.equal(visit({hash:'#journal'}).tracks.length,0);
const rooms=[];
function node() {return {connect(next){return next;}};}
class Room {
  constructor(){this.state='running'; this.delays=[]; rooms.push(this);}
  createMediaElementSource(element){this.element=element; return node();}
  createDelay(){const delayTime={};this.delays.push(delayTime); return {...node(),delayTime};}
  createBiquadFilter(){return {...node(),frequency:{}};}
  createGain(){return {...node(),gain:{}};}
  createStereoPanner(){return {...node(),pan:{}};}
  async close(){this.state='closed';}
}
const withRoom=visit({AudioContext:Room});
await Promise.resolve();
assert.equal(rooms[0].element,withRoom.tracks[0]);
assert.deepEqual(rooms[0].delays.map(d=>d.value),[.29,.56]);
withRoom.sound.click();
assert.equal(rooms[0].state,'closed');
withRoom.sound.click();
await Promise.resolve();
withRoom.skip.onclick();
assert.equal(rooms[1].state,'closed');
const interrupted=visit({AudioContext:Room});
interrupted.skip.onclick();
await Promise.resolve();
assert.equal(rooms.length,2);
console.log('Recorded calls, echoes, browser autoplay block, tap, mute persistence, keyboard and exits passed.');
