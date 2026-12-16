// Two new paintings for the Old King, kept apart from the frozen artwork.
import {once} from '../reading/runtime.mjs';
import {labels} from './pages.mjs';

export const kingAssets={
  'tech-king.webp':'e66434c5e265a8c40cbd8c8a0cfa53cbba28396850a355bfbb3e50ca10748dfe',
  'codes-king.webp':'7a3de4d2f32e03a2ae5b890251da0079bbe5825b3cc495ba98fea18444587de7'
};
export function gallery(js,translated){
  js=once(js,"['vale', 'The Moonlit Vale'],","['vale', 'The Moonlit Vale'], ['king', 'The Old King'],");
  js=once(js,"for (const key of ['--neon','--night','--shine','--gold'])",
    "for (const key of ['--neon','--night','--shine','--gold','--seal-tint'])");
  js=once(js,"root.style.setProperty('--neon',accent(current.tint));",
    "root.style.setProperty('--seal-tint',current.tint);\n      root.style.setProperty('--neon',accent(current.tint));");
  if(!translated){
    return once(js,"if (id === 'punk') art.alt", "if (id === 'king') art.alt = document.body.classList.contains('docs') ? "+
      JSON.stringify(labels.mirror[0])+' : '+JSON.stringify(labels.woods[0])+";\n    if (id === 'punk') art.alt");
  }
  // A preset keeps the same stable slug across domains and languages.
  js=once(js,"const name=current?.name || presets.get(id);",`if(id==='king') {
      presets.set(id,t('gate.king'));
      art.closest('.scene').querySelector('figcaption').textContent=current?.name||t('gate.king');
    }
    const name=current?.name || presets.get(id);`);
  js=once(js," : key ? t('theme.'+key)", " : id==='king' ? t(docs?'gate.mirror':'gate.woods') : key ? t('theme.'+key)");
  js=once(js,"document.addEventListener('caw:language',()=>describe(root.dataset.theme));",
    `function kingName(){
      presets.set('king',t('gate.king'));
      const item=choices.querySelector('[data-preset="king"]');
      if(item) {
        for(const text of item.childNodes)if(text.nodeType===3)text.nodeValue=t('gate.king');
      }
    }
    kingName();
    document.addEventListener('caw:language',()=>{kingName();describe(root.dataset.theme)});`);
  return js;
}

export function scenery(js){
  js=once(js,"'hunter', 'punk'];","'hunter', 'punk', 'king'];");
  js=once(js,"} else if (theme === 'vale') {",`} else if (theme === 'king') {
      const forest = i===0||i===1||i===3||i===5||i===8||i===10||face;
      crop(node,forest?'tech-king':'codes-king',2060/763,1,0,1,forest ? .81 : .76,forest ? .35 : .40,face ? 1.10 : 1);
    } else if (theme === 'vale') {`);
  return once(js,"const portrait = theme === 'hunter'", "const portrait = theme === 'king' || theme === 'hunter'");
}
