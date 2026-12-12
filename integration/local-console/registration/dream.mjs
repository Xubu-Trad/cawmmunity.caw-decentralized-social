import {illustrate,collections,activeTheme,chooseTheme,discovered} from './illustrations.mjs';
import {icon,circuitCrow} from '/dream-icons.mjs';

import {paint,saved,key,valid,defaults,setSize} from './accent.mjs';
const colors=[
  ['Neon green',defaults],['Glacier','#35e5ff'],['Ultraviolet','#a789ff'],
  ['Sakura','#ff68bc'],['Ember','#ff724a'],['Solar','#ffd335']
];
export const themeMenu=
  '<button id="appearance" type="button" aria-haspopup="dialog" aria-label="Customize colors" title="Customize colors">'+icon('theme')+'</button>'+
  '<dialog id="palette" aria-labelledby="palette-title">'+
  '<div class="section-head"><h2 id="palette-title">Colors &amp; banners</h2><button class="tap" id="theme-close" aria-label="Close colors">'+icon('close')+'</button></div>'+
  '<div class="sample">'+circuitCrow()+'<strong></strong></div>'+
  '<div class="swatches">'+colors.map(([label,color])=>'<button aria-label="'+label+'" title="'+label+'" data-tint="'+color+'"></button>').join('')+'</div>'+
  '<div class="tint-choice"><label for="tint">Custom color</label><input type="color" id="tint" value="'+defaults+'"><input id="tint-code" aria-label="Hex color" maxlength="7" spellcheck="false" autocomplete="off"></div>'+
  '<div id="art-field" class="size-choice" hidden><label for="art-select">Illustrations</label><select id="art-select"></select></div>'+
  '<div class="size-choice"><label for="banner-size">Banner height</label><select id="banner-size"><option value="alternate">By page</option><option value="half">½ · Compact</option><option value="short">¾ · Classic</option><option value="tall">1.2× · Tall</option></select></div>'+
  '<p class="helper" id="color-help" role="status">Choose an accent. Your settings stay on this device.</p>'+
  '<div class="actions"><button id="reset-color" type="button">Reset green</button><button id="theme-done" class="primary" type="button">Done</button></div></dialog>';

export function mountTheme(root){
  const get=id=>root.querySelector('#'+id),dialog=get('palette'),input=get('tint'),code=get('tint-code');
  const buttons=dialog.querySelectorAll('[data-tint]');
  function select(value,persist=true){
    value=value.toLowerCase();
    if(!valid(value))return;
    paint(value);
    if(persist)note.textContent='Accent updated. Your artwork stays selected.';
    input.value=value;
    code.value=value.toUpperCase();
    code.removeAttribute('aria-invalid');
    for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.tint===value));
    if(persist){
      try{localStorage.setItem(key,value);}
      catch{get('color-help').textContent='Storage unavailable. This choice lasts until reload.';}
    }
  }
  const art=get('art-select'),sample=dialog.querySelector('.sample'),note=get('color-help');
  const secrets={xubu:6,cipher:4,enkidu:1,shiba:3,gilgamesh:0,eileen:9};
  let last='',times=0,hold;
  function refresh(){
    art.replaceChildren(...discovered().map(id=>new Option(collections[id][0],id)));
    art.value=activeTheme();
    get('art-field').hidden=art.options.length<2;
    sample.dataset.collection=activeTheme();
    illustrate(sample,get('fly')?.closest('.mast')?.dataset.scene||'feed');
    sample.querySelector('strong').textContent=collections[activeTheme()][0];
  }
  function clearSequence(){
    last='';times=0;
    clearTimeout(hold);
  }
  function applyCollection(id,discovery=false){
    clearSequence();
    const fresh=discovery&&!discovered().includes(id);
    select(collections[id][1]);
    const persisted=chooseTheme(id,discovery);
    const name=collections[id][0];
    note.textContent=(fresh?'Unlocked · '+name+'. ':name+' selected. ')+
      (persisted?'Saved on this device.':'Available until reload.');
  }
  art.onchange=()=>applyCollection(art.value);
  for(const btn of buttons){
    const tint=btn.dataset.tint;
    const name=Object.keys(secrets).find(id=>collections[id][1]===tint);
    const count=secrets[name];
    let held=false;
    btn.style.setProperty('--swatch',tint);
    btn.onclick=()=>{
      if(held){held=false;return;}
      select(tint);
      if(tint!==last){times=0;last=tint;}
      if(++times===count)applyCollection(name,true);
    };
    btn.onkeydown=e=>{
      held=false;
      if(e.repeat && (e.key==='Enter'||e.key===' '))e.preventDefault();
      if(count===0&&e.key==='0'&&!e.repeat)applyCollection(name,true);
    };
    if(count!==0)continue;
    // Zero taps. Long press without clicking, or focus the swatch and type 0.
    btn.oncontextmenu=e=>e.preventDefault();
    btn.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return;
      clearSequence();
      held=false;
      hold=setTimeout(()=>{
        if(dialog.open){held=true;applyCollection(name,true);}
      },900);
    };
    btn.onpointercancel=btn.onpointerup=btn.onpointerleave=btn.onblur=()=>clearTimeout(hold);
  }
  input.oninput=()=>{clearSequence();select(input.value);};
  code.oninput=()=>{
    clearSequence();
    const value='#'+code.value.trim().replace(/^#/,'');
    if(valid(value))select(value);
    else code.setAttribute('aria-invalid','true');
  };
  code.onblur=()=>select(input.value,false);
  get('reset-color').onclick=()=>applyCollection('dream');
  get('banner-size').onchange=e=>{clearSequence();setSize(e.target.value);};
  get('appearance').onclick=()=>{
    clearSequence();
    refresh();
    get('banner-size').value=document.documentElement.dataset.panorama;
    dialog.showModal();
  };
  get('theme-close').onclick=get('theme-done').onclick=()=>dialog.close();
  dialog.addEventListener('close',clearSequence);
  window.addEventListener('storage',event=>{
    if(event.key===key || event.key===null)select(saved(),false);
  });
  window.addEventListener('caw-theme',refresh);
  window.addEventListener('hashchange',()=>dialog.close());
  select(saved(),false);
  refresh();
}
