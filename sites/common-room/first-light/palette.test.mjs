// node --test palette.test.mjs. Set CAW_BEFORE to the 17.3 inputs and
// CAW_TECH to the generated cawmmunity.tech directory for byte comparisons.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {paletteDirection} from './palette.mjs';
import {themeCompass} from './compass.mjs';
import {expanded} from './scenes8.mjs';
import {hash,withNotice} from './notice.mjs';
import {paletteNote} from './languages.mjs';

const input=process.env.CAW_BEFORE,output=process.env.CAW_TECH;
const lines=[
  'card.dataset.canvas=key;card.textContent=color.toUpperCase();',
  "for(const [key,val] of canvases)field('paper').add(new Option(val.toUpperCase(),key));",
  "field('art').add(new Option(t('r.blank')+' · '+hex.toUpperCase(),'paper-'+name));"
];
test('Palette text is isolated and the values remain plain. Reject drift and duplicate controls',()=>{
  const out=paletteDirection(lines.join('\n'));
  assert(out.includes("card.dir='ltr';card.textContent=color.toUpperCase()"));
  assert(out.includes("'\\u2066'+hex.toUpperCase()+'\\u2069'"));
  assert(out.includes('new Option(colorLabel(val),key)'));
  assert(out.includes("colorLabel(hex),'paper-'+name"));
  assert.throws(()=>paletteDirection(out));
  for(const line of lines){
    assert.throws(()=>paletteDirection(lines.filter(k=>k!==line).join('\n')));
    assert.throws(()=>paletteDirection([...lines,line].join('\n')));
  }
});
test('Every display language has a plain-text colour note',()=>{
  const langs=JSON.parse(readFileSync(new URL('../../reading/languages.json',import.meta.url)));
  assert.equal(langs.length,29);
  assert.deepEqual(Object.keys(paletteNote).sort(),langs.map(([id])=>id).sort());
  for(const sentence of Object.values(paletteNote)){
    assert.equal(sentence.split('#').length,2);
    // Persian uses the zero-width non-joiner within words.
    assert.doesNotMatch(sentence.replaceAll('\u200c',''),/[<>{}\p{Cc}\p{Cf}]/u);
  }
});
const pins=JSON.parse(readFileSync(new URL('../lanterns/results/build.json',import.meta.url))).builds;
for(const site of ['tech','codes']){
  test(site+' picker reproduces the correction and all 84 existing catalogs',{skip:!input||!output},()=>{
    const host='cawmmunity.'+site;
    const ref=readFileSync(join(input,host,'public','i-tools.js'));
    const folder=join(output,'..',host,'public');
    const before=expanded(withNotice(site,'i-tools.js',ref,pins[site].files['i-tools.js']).toString(),true);
    assert.equal(hash(Buffer.from(before)),'44af52a6eb2aea2c242ac5b1e86bfe88b8fc9bc91c6f984d6cc88129d19a6c73');
    assert.equal(readFileSync(join(folder,'i-tools.js'),'utf8'),themeCompass(paletteDirection(before)));
    const words=readdirSync(folder).filter(n=>n.startsWith('words-')).sort()
      .map(n=>[n,hash(readFileSync(join(folder,n)))]);
    assert.equal(words.length,84);
    assert.equal(hash(Buffer.from(JSON.stringify(words))),'588e0b95218bc465a09ec8bd06c3ee05bdc74cabd15cd31de4a72d074b671ba2');
    assert(readFileSync(join(folder,'index.html'),'utf8').includes(paletteNote.en));
  });
}
