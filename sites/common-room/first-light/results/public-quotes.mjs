// Print the signed-out regression harness used on the two public examples.
// The source tree belongs at source/ and the generated file in tests/ next to it.
// No network or executable download in this step. Public posts may change.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

async function checkExamples(p,root,room) {
  assert.equal(root,'https://cawmmunity.tech');
  const rows=[];
  for(const [note,target,hasImage] of [[11,10,false],[12,9,true]]){
    await p.evaluate(n=>{location.hash='journal/post/'+n},note);
    const card=p.locator('article.note[data-note="'+note+'"] .folio-card');
    await card.first().waitFor();
    assert.equal(await card.count(),1);
    await card.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
    assert.equal(await card.getAttribute('href'),'#journal/post/'+target);
    const stats=await card.evaluate(async node=>{
      const img=node.querySelector('img');
      if(img)await img.decode();
      const area=node.closest('.note-copy');
      const saved=area.querySelector('.folio-excerpt');
      return {
        plain:node.querySelectorAll('a,button,iframe,video,audio,script').length===0,
        photo:img?img.getAttribute('src')===('/api/photo/'+node.querySelector('.folio-citation bdi:last-of-type').textContent.slice(1)+'/0')&&img.naturalWidth>0&&img.naturalHeight>0:null,
        count:node.querySelectorAll('img').length,
        excerpt:!!saved&&saved.hidden,
        control:area.querySelector('.folio-show-source')?.getAttribute('aria-expanded')==='false',
        fits:node.scrollWidth<=node.clientWidth+1
      };
    });
    assert(stats.plain&&stats.fits&&stats.excerpt&&stats.control);
    assert.equal(stats.count,Number(hasImage));
    assert.equal(stats.photo,hasImage?true:null);
    assert.equal(await p.locator('article.note[data-note="'+note+'"] .folio-card .folio-card').count(),0);
    assert.equal(await p.locator('.door-bar').first().getAttribute('data-member'),'guest');
    assert.equal(await p.locator('#pen-name,.profile-editor,.folio-edit,[data-act=remove],[data-act=erase],[data-act=export]').count(),0);
    await room(p);
    rows.push(stats);
  }
  return rows;
}

let source=readFileSync(new URL('../journey.mjs',import.meta.url),'utf8');
function change(before,after){
  assert.equal(source.split(before).length,2,'Review the upstream harness');
  source=source.replace(before,()=>after);
}
change("from './wayfinding.mjs';","from '../source/sites/common-room/first-light/wayfinding.mjs';");
change("const here=import.meta.dirname;","const here=resolve(import.meta.dirname,'../source/sites/common-room/first-light');\nassert.equal(local,false);assert.equal(version,'tech');");
const reader="async function readOnly(site,origin,w,h,lang){";
change(reader,'\n'+checkExamples.toString()+'\n\n'+reader);
change("      await p.evaluate(()=>location.hash='#journal/profile');","      checks.citations=await checkExamples(p,origin,room);\n      await p.evaluate(()=>location.hash='#journal/profile');");
process.stdout.write(source);
