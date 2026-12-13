import {panels} from './plates.mjs';

export const collections={
  vale:['The Moonlit Vale','#39ff77'],
  dream:['A Hunter’s Dream','#39ff77'],
  xubu:['Xubu Trad','#39ff77'],
  eileen:['Eileen the Crow','#ffd335'],
  cipher:['White Hat','#35e5ff'],
  gilgamesh:['Gilgamesh','#ff724a'],
  enkidu:['Enkidu','#a789ff'],
  shiba:['Shiba Inu','#ff68bc']
};
const libraryKey='caw.illustrations.v1';
const artBase=new URL(location.protocol==='file:'?'art/':'./',import.meta.url).href;
const known=id=>typeof id==='string' && Object.hasOwn(collections,id);
function readLibrary(){
  const found=new Set(['vale','dream']);
  try{
    const {active,found:unlocked}=JSON.parse(localStorage.getItem(libraryKey));
    if(Array.isArray(unlocked))for(const id of unlocked)if(known(id))found.add(id);
    return {active:found.has(active)?active:'vale',found};
  }catch{return {active:'vale',found};}
}
let library=readLibrary();
export function discovered(){return [...library.found];}
export function activeTheme(){return library.active;}
export function chooseTheme(id,unlock=false){
  if(!known(id))return false;
  if(unlock)library.found.add(id);
  if(!library.found.has(id))return false;
  library.active=id;
  let persisted=true;
  try{localStorage.setItem(libraryKey,JSON.stringify({found:discovered(),active:id}));}
  catch{persisted=false;}
  displayTheme();
  return persisted;
}

const destinations=['feed','following','threads','thread','compose','profile',
  'messages','wallet','transfer','checkpoint','watch','forum'];
export function valePath(scene){
  const index=destinations.indexOf(scene);
  if(index<0)throw Error('Unknown landscape');
  return artBase+'vale'+index+'.webp';
}
// Each plate contains six original paintings. Rows have individually measured
// edges so banners never show the neighbouring panel, even in compact mode.
export function illustrate(host,scene,theme=activeTheme()){
  const old=host.querySelector(':scope > .scene-plate');
  const index=destinations.indexOf(scene);
  if(index<0 || !known(theme) || theme==='dream' || (theme==='vale' && host.classList.contains('sky'))){
    old?.remove();
    return;
  }
  const landscape=theme==='vale';
  const plate=theme+Math.floor(index/6);
  const slot=index%6;
  const identity=landscape?'vale'+index:plate+'-'+slot;
  if(old?.dataset.panel===identity)return old.firstChild;
  const clip=document.createElement('div');
  clip.className='scene-plate';
  clip.dataset.panel=identity;
  clip.setAttribute('aria-hidden','true');
  const img=new Image();
  img.alt='';
  img.decoding='async';
  clip.append(img);
  old?old.replaceWith(clip):host.append(clip);
  if(landscape){
    img.src=valePath(scene);
    return img;
  }
  const [width,height,edges,foci]=panels[plate];
  const top=edges[slot]+4,bottom=edges[slot+1]-4;
  const focal=foci?.[slot]??(index===2 ? .32 : .45);
  img.src=artBase+'theme-'+plate+'.png';
  // Container units implement cover within just this row. Horizontal cropping
  // keeps the right-hand portrait and leaves the left side free for titles.
  img.style.width='max(101cqw,'+(width/(bottom-top)*100).toFixed(4)+'cqh)';
  img.style.top=(focal*100)+'%';
  img.style.transform='translate(-76%,-'+((top+(bottom-top)*focal)/height*100).toFixed(5)+'%)';
  return img;
}
function displayTheme(){
  document.documentElement.dataset.theme=activeTheme();
  for(const el of document.querySelectorAll('.landscape[data-scene]'))illustrate(el,el.dataset.scene);
  window.dispatchEvent(new Event('caw-theme'));
}
displayTheme();
window.addEventListener('storage',event=>{
  if(event.key===libraryKey || event.key===null){library=readLibrary();displayTheme();}
});
