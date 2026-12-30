// Fixed hex codes use left-to-right order even in a right-to-left document.
// The controls carry ordinary keys and hex values. Isolates are display only.
import assert from 'node:assert/strict';

export function paletteDirection(source){
  const replaceOne=(old,next)=>{
    assert.equal(source.split(old).length,2,'Unexpected theme picker source');
    source=source.replace(old,()=>next);
  };
  replaceOne('card.dataset.canvas=key;card.textContent=color.toUpperCase();',
    "card.dataset.canvas=key;card.dir='ltr';card.textContent=color.toUpperCase();");
  // Native option labels cannot have a <bdi> child. Wrap the constant, never
  // the translation or a name typed by a visitor. LRI and PDI delimit it.
  const paper="for(const [key,val] of canvases)field('paper').add(new Option(val.toUpperCase(),key));";
  replaceOne(paper,[
    "const colorLabel=hex=>'\\u2066'+hex.toUpperCase()+'\\u2069';",
    "  for(const [key,val] of canvases)field('paper').add(new Option(colorLabel(val),key));"
  ].join('\n'));
  replaceOne("new Option(t('r.blank')+' · '+hex.toUpperCase(),'paper-'+name)",
    "new Option(t('r.blank')+' · '+colorLabel(hex),'paper-'+name)");
  return source;
}
