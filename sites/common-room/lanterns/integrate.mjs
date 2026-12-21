// Overlay only the gallery, static art selectors, localized Journal route choice
// and effects in the verified Reading 17.2 client. No API or sign-in changes.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {themes,topics,catalog,collection} from './catalog.mjs';
const fragment=file=>readFileSync(join(import.meta.dirname,file),'utf8');
function once(source,before,after){
  assert.equal(source.split(before).length,2, 'Missing or ambiguous marker '+before);
  return source.replace(before,()=>after);
}
function section(text,start,end,replacement){
  const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
  assert(a>=0 && b>a,'Unexpected region '+start);
  return once(text,text.slice(a,b),replacement+'\n');
}
const illustrations = {
  dream:['A silver-haired hunter and a crow in the moonflower garden.','The hunter looks up into a brass model of the heavens.'],
  hunter:['A hunter beneath a cathedral clock and a flock of crows.','A hunter charts the eclipse through a brass telescope.'],
  king:['Fire lights the Old King and the crow at his shoulder.','The Old King bends over a miniature city.'],
  gilgamesh:['Gilgamesh looks across the towers of Uruk at night.','Gilgamesh measures the stars with a golden rule.'],
  enkidu:['Enkidu rests beside a white lion under wisteria.','Enkidu touches the light at the centre of a celestial sphere.'],
  cipher:['The White Hat and a white raven guard an ice cathedral.','The White Hat traces the orbits of a crystal sky.'],
  punk:['A courier and a neon crow above a rain-soaked skyline.','A courier connects a loom of glowing signal wires.'],
  herring:['A red herring and a crow follow a thread past a bell tower.','The red thread winds through clockwork.'],
  arcade:['A crow glows on a cabinet in an empty pixel arcade.','An old monitor lights up an attic workshop.'],
  rail:['The last train follows a coastal line at sunset.','The view through the cab window of a forest train.'],
  orbit:['An astronaut looks across the moon toward a ringed planet.','A launch lights up a radio telescope at dusk.'],
  tide:['A crow watches waves break over a lighthouse.','A beam reaches through a lighthouse lens.']
};
export function gallery(source,localized){
  let s=source;
  const maps='  const extra = '+JSON.stringify(collection)+';\n'+
    '  for(const [key,name] of extra)presets.set(key,name);\n';
  const imageFor='  const artwork='+catalog()+';\n'+
    "  const site=document.body.classList.contains('docs')?'codes':'tech';\n"+
    "  function imageFor(id,companion=false){\n"+
    "    return new URL(artwork(id,companion?'bridge-'+site:site)+'.webp',base).href;\n"+
    "  }\n";
  if(!localized){
    s=once(s,"['punk', 'Neon Cryptopunk']", "['punk','Cyberpunk'], ['king','The Old King'], ['ryoshi','Ryoshi']");
    s=once(s,'  const art = document.querySelector',maps+'  const art = document.querySelector');
    s=once(s,"  const companionBase = companionArt.src.slice(0, -'vale.webp'.length);",imageFor);
    s=once(s,"base + button.dataset.preset + '.webp'","imageFor(button.dataset.preset)");
    s=once(s,"base+field('art').value+'.webp'","imageFor(field('art').value)");
    s=once(s,"base + id + '.webp'","imageFor(id)");
    s=once(s,"companionBase + id + '.webp'","imageFor(id,true)");
    return s;
  }
  s=once(s,'  const allPresets=new Map(presets);',maps+'  const allPresets=new Map(presets);');
  s=section(s,"  const companionBase = companionArt.src","  const toggle =",imageFor);
  s=once(s,"card.style.setProperty('--surface',color);",
    "card.style.setProperty('--surface',color);\n    card.style.setProperty('--swatch-label',ratio('#ffffff',color)>ratio('#000000',color)?'#fff':'#000');");
  s=once(s,'  // All twelve originals','  for(const [key] of extra)library.append(choices.querySelector(\'[data-preset="\'+key+\'"]\'));\n  // All twelve originals');
  s=once(s,'const swatch=choices.querySelector','const swatch=modal.querySelector');
  s=once(s,"for(const b of library.children)b.setAttribute","for(const b of library.querySelectorAll('[data-canvas]'))b.setAttribute");
  s=once(s,"if (!choices.querySelector('img')) choices.querySelectorAll('[data-preset]').forEach(preview);",
    "if (!choices.querySelector('img')) modal.querySelectorAll('[data-preset]').forEach(preview);");
  s=once(s,"for (const b of choices.children) b.setAttribute","for (const b of modal.querySelectorAll('[data-preset]')) b.setAttribute");
  s=section(s,'    const key={vale:docs?', "    toggle.setAttribute('aria-label',t('theme.current'",[
    "    const name=current?.name || allPresets.get(id);",
    "    if(id==='king')art.closest('.scene').querySelector('figcaption').textContent=name;",
    '    const pictures='+JSON.stringify(illustrations)+';',
    "    const plate=pictures[id]?.[docs?1:0];",
    "    art.alt=current?.cover ? t('theme.custom',{name}) : id==='blank' ? '' :",
    "      plate ? (root.lang.startsWith('en') ? plate : t('theme.illustration',{name})) :",
    "      id==='ryoshi' ? t(docs?'watch.desk':'watch.ryoshi') :",
    "      id==='vale' ? t(docs?'theme.guide':'theme.vale') : t(docs?'theme.study':'theme.city',{name});"
  ].join('\n'));
  return s;
}

export function journal(source,localized){
  for(const id of topics)assert(source.includes("'"+id+"'"),'Unknown Board '+id);
  // Use a Map to prevent inherited properties or arbitrary user strings from
  // reaching the existing template. Detail routes share their section's art.
  return section(source,"    const scene = id === 'boards'",'    const [title, content] = live',[
    "    const journalScenes=new Map([['u','profile'],['author','profile'],['profile','profile'],",
    "      ['following','following'],['threads','threads'],['post','post'],['general','general'],",
    "      ['thread','thread'],['samples','samples'],['receiver','receiver'],['receiver-limit','receiver']]);",
    "    const scene = id==='boards' ? (board?.[1] || 'boards') : part ?",
    "      'journal-'+(journalScenes.get(part)||'samples') : 'journal';"
  ].join('\n'));
}
export function scenes(source,localized){
  const prefix=[
    '  const allowedThemes='+JSON.stringify(themes)+';',
    '  const artwork='+catalog()+';',
    localized?"  const zoomTitle=name=>window.cawLanguage.message('theme.zoom',{name});":
      "  const zoomTitle=name=>'Enlarge '+name+' illustration';",
    fragment('paint.js')
  ].join('\n');
  let s=section(source,localized?'  const royal =':'  const sets =','  const chapters =',prefix);
  if(!localized) {
    s=once(s,'function enlarge(id, label) {','function enlarge(id, label, chapter=false) {');
    s=once(s,'paintScene(picture, id);','paintScene(picture, id, chapter);');
    s=once(s,'zoom.onclick = () => enlarge(id, label);','zoom.onclick = () => enlarge(id, label, true);');
    s=once(s,'      paintScene(img, id);','      paintScene(img, id, true);');
  }
  s=once(s,'    dialog.showModal();',[
    "    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});",
    "    dialog.showModal();"
  ].join('\n'));
  return s;
}

export function motion(source){
  let s=once(source,'  function weather(t) {',fragment('sky.js')+'\n  function weather(t) {');
  s=once(s,"    if (presence>.01) glow", "    nightSky(t,pulse);\n    if (presence>.01) glow");
  s=once(s,"theme==='shiba' || theme==='dream' || theme==='hunter'", "theme==='shiba' || theme==='dream' || theme==='hunter' || theme==='enkidu'");
  // The existing motion switch is in the keyboard order. Enter or Space on
  // a zoom control also wakes the scene when the dialog closes.
  s=once(s,"  const dialogs=new MutationObserver(sync);",[
    "  document.addEventListener('close',e=>{",
    "    if(e.target.matches('.reader-plate') && !paused() && !disabled() && host.isConnected)summon(.72*w,.44*h);",
    "    sync();",
    "  },true);",
    "  const dialogs=new MutationObserver(sync);"
  ].join('\n'));
  s=once(s,"    animation=requestAnimationFrame(loop);\n  }\n  function sync()",[
    "    if(!document.querySelector('dialog[open]'))animation=requestAnimationFrame(loop);",
    "    else last=0;",
    "  }",
    "  function sync()"
  ].join('\n'));
  return s;
}
