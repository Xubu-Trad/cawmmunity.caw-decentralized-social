// Creates an offline, version-bound review packet. Installs no translations.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {hash,sha,languages,validate} from '../reading/catalog.mjs';
import {pinned} from '../reader-review/priority.mjs';
import {expanded,labels} from './pages.mjs';
const initial=JSON.parse(readFileSync(new URL('contributions.json',import.meta.url)));
const domains=['cawmmunity.tech','cawmmunity.codes'];
const locales=['ja','fa','es'];
const priority=[...pinned,...Object.keys(labels).map(k=>'gate.'+k)];
const questions={
  fr:'Au Burkina Faso, quelles langues utilisez-vous pour lire ces pages ? Le mooré, le dioula, le fulfuldé ou une autre langue ?',
  hi:'भारत में आप ये पन्ने किस भाषा में पढ़ना चाहेंगे? बांग्ला, तमिल या कोई और भाषा?',
  'pt-BR':'Estas sugestões usam português do Brasil. Que termos precisam de uma versão local?'
};

export function table(starters=initial){
  const catalogs=expanded(),en=catalogs.en;
  assert.equal(Object.keys(en).length,985);
  assert.equal(priority.length,91);
  assert.equal(new Set(priority).size,91);
  for(const k of priority)assert.ok(Object.hasOwn(en,k));
  assert.equal(catalogs.ja['home.status'],'Sepoliaテストネット・公開準備は保留中');
  assert.deepEqual(Object.keys(starters).sort(),['fr','zh-Hans','zh-Hant','hi','id','vi','nl','pl','it','ar','pt-BR','fil'].sort());
  const languagesTable=languages.map(([id,native,alias,dir])=>{
    const locale=id==='pt'?'pt-BR':id;
    const phrases=catalogs[id]??starters[locale]??{};
    if(starters[locale]){
      assert.deepEqual(Object.keys(phrases).sort(),Object.keys(initial.fr).sort());
      assert.equal(Object.keys(phrases).length,19);
      const restricted=Object.fromEntries(Object.keys(phrases).map(k=>{assert.ok(Object.hasOwn(en,k));return [k,en[k]]}));
      validate(id,restricted,phrases);
      for(const [k,v] of Object.entries(phrases)){
        for(const literal of ['Whispers','Sepolia','CAW'])if(en[k].includes(literal))assert.ok(v.includes(literal),k);
      }
    }
    const total=Object.keys(en).length,count=Object.keys(phrases).length;
    return {id,locale,native,alias,dir,question:questions[locale]??null,total,count,missing:total-count,
      coverage:catalogs[id]?(id==='en'?'SOURCE':'FULL_DRAFT'):count?'SUGGESTIONS_ONLY':'REQUESTED',
      humanReviewed:0,approved:0,liveThisRelease:0,
      fingerprint:hash(phrases),priorityAvailable:priority.filter(k=>Object.hasOwn(phrases,k)).length};
  });
  return {languages:languagesTable,priority,original:hash(en),scopes:domains,installedInPreview:Object.keys(catalogs),published:false};
}

// Compare separately authenticated review records with these exact bytes.
// A file alone cannot grant approval or change the catalog gate.
export function checkScope(record,meta,domain,locale,stage){
  assert.ok(locales.includes(locale) && domains.includes(domain) && ['first','paired'].includes(meta.mode));
  assert.equal(meta.edition,'Reading 7');
  assert.ok(['native','bilingual'].includes(stage));
  const site=meta.sites.filter(s=>s.domain===domain);
  assert.equal(site.length,1);
  const row=table().languages.find(l=>l.locale===locale);
  const bindings={edition:'Reading 7',stage,locale,domain,revision:meta.revision,mode:meta.mode,
    inventory:meta.inventory,worker:site[0].worker,catalog:row.fingerprint};
  for(const [k,value] of Object.entries(bindings))assert.equal(record[k],value,k);
  assert.match(record.worker,/^[0-9a-f]{64}$/);
  assert.match(record.inventory,/^[0-9a-f]{64}$/);
  assert.match(record.revision,/^[0-9a-f]{40}$/);
  assert.match(record.reviewRef,/^[A-Za-z0-9._-]{4,64}$/);
  const keys=stage==='native'?Object.keys(expanded().en):priority;
  assert.deepEqual(Object.keys(record.choices).sort(),[...keys].sort());
  for(const key of keys)assert.equal(record.choices[key],'ACCEPT',key);
  return 'MATCH_ONLY';
}
export function checkPair(native,bilingual,meta,domain,locale){
  checkScope(native,meta,domain,locale,'native');
  checkScope(bilingual,meta,domain,locale,'bilingual');
  assert.notEqual(native.reviewRef,bilingual.reviewRef);
  return {matches:true,reviewerIdentityVerified:false,publicationApproved:false};
}

export function packet(folder,out){
  const write=(name,data)=>writeFileSync(join(out,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  const matrix=table(),catalogs=expanded();
  const versions=['first','paired'].map(mode=>{
    const root=join(folder,mode);
    const manifest=JSON.parse(readFileSync(join(root,'release.json')));
    assert.equal(manifest.mode,mode);
    assert.equal(manifest.edition,'Reading 7');
    assert.equal(sha(readFileSync(join(root,'preview/SHA256SUMS'))),manifest.inventory);
    for(const site of manifest.sites){
      assert.ok(domains.includes(site.domain));
      assert.equal(sha(readFileSync(join(root,site.domain,'dist/server/index.js'))),site.worker);
    }
    return manifest;
  });
  assert.equal(versions[0].revision,versions[1].revision);
  mkdirSync(out);
  write('scope.json',{...matrix,versions});
  for(const {id,locale,dir,question} of matrix.languages){
    const chosen=catalogs[id]??initial[locale];
    if(id==='en'||!chosen)continue;
    const terms=Object.entries(chosen).map(([key,proposed])=>({key,source:catalogs.en[key],proposed,priority:priority.includes(key)}));
    write(locale+'.json',{locale,dir,question,terms});
    if(locales.includes(locale))for(const v of versions)for(const role of ['native','bilingual'])for(const site of v.sites){
      const keys=role==='native'?Object.keys(chosen):priority;
      write([locale,v.mode,site.domain,role,'json'].join('.'),{edition:v.edition,stage:role,locale,domain:site.domain,revision:v.revision,
        mode:v.mode,inventory:v.inventory,worker:site.worker,catalog:hash(chosen),reviewRef:'',
        choices:Object.fromEntries(keys.map(k=>[k,'UNREVIEWED']))});
    }
  }
  console.log('29 register entries, 4 preview catalogs, 12 partial drafts, 24 unfilled reviews. HOLD.');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(process.argv.length!==4)throw Error('Use release root and new review directory');
  packet(...process.argv.slice(2));
}
