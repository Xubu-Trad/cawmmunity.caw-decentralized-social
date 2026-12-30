// Insert into the existing gallery closure. No extra catalogue, image loader,
// storage or URL path. Browsing with arrow keys never commits a selection.
import assert from 'node:assert/strict';

function mountCompass(){
  const bar=document.createElement('div'), list=document.createElement('select'), apply=document.createElement('button');
  bar.className='theme-compass';
  list.id='theme-compass';
  list.setAttribute('aria-labelledby','preset-heading');
  apply.type='button';
  bind(apply,'theme.save');
  bar.append(list,apply);
  choices.before(bar);
  const shelf=new Set(extra.map(([key])=>key));
  function changed(){
    apply.disabled=!presets.has(list.value)||(!current&&list.value===root.dataset.theme);
  }
  list.onchange=changed;
  apply.onclick=()=>{
    changed();
    if(!apply.disabled)choose(list.value);
  };
  return function refreshCompass(id){
    list.replaceChildren();
    // A saved design may share both its name and its base with a preset.
    // Give it a separate, non-actionable row. Never interpret user markup.
    if(current||!presets.has(id)){
      const tag=document.createElement('option');
      tag.value='';
      tag.disabled=true;
      tag.textContent=current?t('theme.saved')+' · \u2068'+current.name+'\u2069':t('watch.blank');
      list.append(tag);
    }
    const first=document.createElement('optgroup'), more=document.createElement('optgroup');
    first.label=t('theme.presets');
    more.label=t('r.library');
    for(const [key,name] of presets){
      const item=document.createElement('option');
      item.value=key;
      item.textContent=name;
      item.dir='auto';
      (shelf.has(key)?more:first).append(item);
    }
    list.append(first,more);
    list.value=!current&&presets.has(id)?id:'';
    changed();
  };
}

export function themeCompass(source){
  const replace=(needle,value)=>{
    assert.equal(source.split(needle).length,2,'Unexpected theme picker source at '+needle);
    source=source.replace(needle,()=>value);
  };
  replace('  choices.after(more,library);',
    '  choices.after(more,library);\n  const refreshCompass=('+mountCompass.toString()+')();');
  replace('    studio.open=dirty;', '    refreshCompass(root.dataset.theme);\n    studio.open=dirty;');
  replace('  function describe(id){','  function describe(id){\n    refreshCompass(id);');
  replace('String(b.dataset.preset === id)', 'String(!current && b.dataset.preset === id)');
  return source;
}
