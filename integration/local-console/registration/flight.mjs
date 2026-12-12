import {createSkywriting} from './skywriting.mjs';
import {illustrate,activeTheme,collections} from './illustrations.mjs';
const scenes={
  feed:['dream','Silver-haired messenger overlooking the moonlit workshop and white flowers'],
  following:['following','Lantern bearers crossing a rain-slick viaduct'],
  threads:['threads','A web of green light over the rooftops'],
  thread:['thread','A gloved hand breaking an emerald crow seal'],
  compose:['compose','A scribe at a candlelit window'],
  profile:['profile','A silver-haired keeper in an ornate mirror'],
  messages:['messages','A black crow whispering to a dark-haired messenger']
};
export function mountFlight(header){
  const sky=document.createElement('div');
  sky.className='sky';
  sky.innerHTML='<img class="panorama" alt="" decoding="async">'+
    '<canvas aria-hidden="true" hidden></canvas>'+
    '<button type="button" id="fly" aria-label="Replay CAW skywriting" title="Replay CAW skywriting">'+
    '<span aria-hidden="true"><svg viewBox="0 0 28 22" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">'+
    '<path d="M3 4l11 4 4-2 5 1 3 3-6 1-4 4-5-1-8 5 4-6-5-5 7 2z"/><circle cx="20" cy="8" r=".8"/>'+
    '<path d="M8 7l6 4-4 1-3 3"/></svg></span></button>';
  header.prepend(sky);
  const img=sky.querySelector('img'),canvas=sky.querySelector('canvas'),button=sky.querySelector('#fly');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const flight=createSkywriting(canvas,header,stop);
  let automatic=0,first=true;
  function stop(){
    clearTimeout(automatic);
    flight.stop();
    delete sky.dataset.flying;
    button.setAttribute('aria-label','Replay CAW skywriting');
    button.title='Replay CAW skywriting';
  }
  function launch(){
    stop();
    if(header.dataset.scene!=='feed')return;
    sky.dataset.flying='true';
    button.setAttribute('aria-label','Stop CAW skywriting');
    button.title='Stop CAW skywriting';
    flight.start();
  }
  button.onclick=()=>sky.dataset.flying?stop():launch();
  button.onpointermove=e=>{
    if(reduced.matches||e.pointerType==='touch')return;
    const rect=button.getBoundingClientRect();
    button.style.setProperty('--lantern-x',e.clientX-rect.x+'px');
    button.style.setProperty('--lantern-y',e.clientY-rect.y+'px');
  };
  reduced.addEventListener('change',stop);
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function artwork(){
    const scene=header.dataset.scene;
    if(!scenes[scene])return;
    const plate=illustrate(sky,scene);
    img.alt=plate?collections[activeTheme()][0]+' · '+scene:scenes[scene][1];
    return plate||img;
  }
  window.addEventListener('caw-theme',artwork);
  return {show(scene){
    if(scene===header.dataset.scene)return;
    stop();
    header.dataset.scene=scene;
    button.hidden=scene!=='feed';
    if(!scenes[scene])return;
    const [asset]=scenes[scene];
    const path='/'+(scene==='feed'?'':'scene-')+asset+'.png';
    if(img.getAttribute('src')!==path)img.src=path;
    const painting=artwork();
    if(scene==='feed' && first){
      first=false;
      const ready=document.readyState==='complete'?Promise.resolve():new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
      Promise.all([ready,painting.decode()]).then(()=>{
        if(!reduced.matches && !document.hidden && !sky.dataset.flying && header.dataset.scene==='feed')
          automatic=setTimeout(()=>{if(!document.hidden && !reduced.matches)launch();},390);
      }).catch(()=>{}); // Art failure must never block social or wallet flows.
    }
  }};
}
