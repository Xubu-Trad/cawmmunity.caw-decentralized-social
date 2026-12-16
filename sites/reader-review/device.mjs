// Identify the two preview variants for volunteer device observations.
// The commit is a supplied label. Match it against a separately obtained revision.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {read,sha} from '../reading/catalog.mjs';
const [file,revision,out,...extra]=process.argv.slice(2);
assert.ok(file&&out&&extra.length===0&&/^[a-f0-9]{40}$/.test(revision||'')&&!/^0+$/.test(revision),
  'Supply first/separate.json, the full checked Git revision, and a new output HTML path');
const paired=read('candidate.json'), first=readFileSync(file);
assert.equal(sha(paired),'fa43524d6063bf887d21250e80506c2e882172198945e228c3b57013690c546a');
assert.equal(sha(first),'e004df685ce1ee1257b08c946018e890fcbd13a77d43cae57de2d2fc8275964b');
const p=JSON.parse(paired),a=JSON.parse(first);
assert.equal(a.candidate,sha(paired));
assert.equal(p.ledger.companion.inventory,a.sourceInventory);
assert.equal(a.use,'ONE_SITE_WITH_LEGACY_PEER');
const release={github:revision,candidate:a.candidate,first:sha(first),domains:{},compatibility:{}};
for (const manifest of [a,p]){
  assert.equal(manifest.release,'HOLD');
  assert.equal(manifest.publicSigning,false);
  assert.equal(manifest.deploy,false);
  for(const suffix of ['codes','tech']){
    const site=manifest.sites.find(x=>x.domain==='cawmmunity.'+suffix);
    assert.equal(site.publicTransactions,false);
    const item={site:suffix,label:manifest===a?'First site':'Paired',version:null,source:revision,
      worker:site.worker,inventory:site.inventory};
    if(manifest===a)release.compatibility[suffix]=item;
    else release.domains[suffix]=[item];
  }
}
const template=readFileSync(new URL('device.html',import.meta.url),'utf8');
const page=template.replace('__VERSION__',()=>JSON.stringify(release).replaceAll('<','\\u003c'));
const pin=tag=>createHash('sha256').update(page.split('<'+tag+'>')[1].split('</'+tag+'>')[0]).digest('base64');
const html=page.replace('STYLEPIN',pin('style')).replace('SCRIPTPIN',pin('script'));
assert.ok(!/__VERSION__|STYLEPIN|SCRIPTPIN|unsafe-inline/.test(html));
writeFileSync(out,html,{flag:'wx'});
console.log(JSON.stringify({candidate:a.candidate,first:sha(first),revision,device:sha(html)}));
