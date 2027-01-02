import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
export const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const labels=JSON.parse(source('labels.json'));
const locales=Object.keys(JSON.parse(source('../question/words.json')));
assert.deepEqual(Object.keys(labels).sort(),locales.sort());
for(const [code,row] of Object.entries(labels)){
  assert.equal(row.length,10,code);
  for(const text of row)
    assert(text&&text.trim()===text&&text.length<150&&!/[<>\\\x00-\x1f]/u.test(text),code);
}
export function bundle(keys){
  const phrases=Object.fromEntries(Object.entries(labels).map(([code,row])=>[code,
    Object.fromEntries(Object.entries(keys).map(([name,i])=>[name,row[i]]))]));
  return 'const glosses='+JSON.stringify(phrases)+';\nconst captionFor=key=>(glosses[ui.language]||glosses.en)[key];';
}
export function patch(input,replacements){
  for(const [anchor,body] of replacements){
    assert(anchor&&input.split(anchor).length===2,'check exact input for '+anchor.slice(0,75));
    input=input.replace(anchor,()=>body);
  }
  return input;
}
