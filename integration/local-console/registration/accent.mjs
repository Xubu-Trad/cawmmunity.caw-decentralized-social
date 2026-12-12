import './illustrations.mjs';
const key='caw.appearance.v1';
const defaults='#39ff77';
const valid=value=>/^#[\da-f]{6}$/i.test(value);
// Use the exact pick for decoration and a separate contrast floor for text
// and filled actions. Preserve the tone of the ink and shadows in the art.
function paint(value){
  const [r,g,b]=value.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
  const max=Math.max(r,g,b),delta=max-Math.min(r,g,b);
  const hue=!delta?0:60*(max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4);
  const lightness=([r,g,b])=>.2126*r**2.2+.7152*g**2.2+.0722*b**2.2;
  let tint=[r,g,b];
  while(lightness(tint)<.47)tint=tint.map(v=>v*.92+.08);
  const style=document.documentElement.style;
  style.setProperty('--pick',value);
  style.setProperty('--light','rgb('+tint.map(v=>Math.round(v*255)).join(' ')+')');
  style.setProperty('--art-hue',(value===defaults?0:hue-140)+'deg');
  style.setProperty('--art-sat',value===defaults?'1':String(Math.min(1.25,delta*2)));
}
function saved(){
  try{const s=localStorage.getItem(key);if(valid(s))return s;}
  catch{}
  return defaults;
}
paint(saved());

const sizeKey='caw.panorama.v1';
const sizes=['alternate','half','short','tall'];
function changeSize(value){
  document.documentElement.dataset.panorama=sizes.includes(value)?value:'alternate';
}
function loadSize(){
  try{changeSize(localStorage.getItem(sizeKey));}catch{changeSize('alternate');}
}
export function setSize(value){
  changeSize(value);
  try{localStorage.setItem(sizeKey,value);}catch{}
}
loadSize();
window.addEventListener('storage',event=>{
  if(!event.key || event.key===key)paint(saved());
  if(!event.key || event.key===sizeKey)loadSize();
});
export {paint,saved,key,valid,defaults};
