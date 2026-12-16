// Optional FIRST release of just one site while its partner still has the old pages.
// Build from the exact, separately reviewed reading preview. No hosted operations.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {input,build,sha} from '../reading/host.mjs';

export const candidate='8827ee49527fbafab240f84a045ba56c927c11bb6538d4d321fda209cefae99a';
const domains=['cawmmunity.codes','cawmmunity.tech'];
const gate="    const original = link.href;\n    url.hash = '~' + window.cawLanguage.language + '/' + url.hash.slice(1);";
const guard=`    // A legacy partner expects #journal, #boards and #account-proof literally.
    // Keep the language marker on internal links and on a local two-page mirror.
    if (url.origin !== location.origin) return;
    const peer = location.hostname === 'cawmmunity.codes' ? '/tech' :
      location.hostname === 'cawmmunity.tech' ? '/codes' : '';
    if (peer && (url.pathname === peer || url.pathname === peer+'.html')) return;`;

export function stageLanguageLinks(js){
  assert.equal(js.split(gate).length,2,'unexpected link handler');
  assert.ok(!js.includes(guard),'do not apply twice');
  return js.replace(gate,guard+'\n'+gate);
}

export function separate(preview,out){
  const raw=readFileSync(new URL('../reading/candidate.json',import.meta.url));
  assert.equal(sha(raw),candidate,'different candidate');
  const main=JSON.parse(raw);
  assert.equal(main.release,'HOLD');
  assert.equal(main.deploy,false);
  assert.equal(main.publicSigning,false);
  const origin=realpathSync(preview);
  const pinned=main.ledger.companion.inventory;
  assert.equal(sha(readFileSync(join(origin,'SHA256SUMS'))),pinned,'different source inventory');
  const target=join(out,'preview');
  mkdirSync(out);
  mkdirSync(target);
  const changes={},lines=[];
  let copied=0;
  for(const domain of domains){
    const {map}=input(origin,domain);
    mkdirSync(join(target,domain));
    for(const [name,old] of map){
      const path=domain+'/'+name;
      let bytes=old;
      if(name==='i18n.js'){
        bytes=Buffer.from(stageLanguageLinks(old.toString('utf8')));
        changes[path]={from:sha(old),to:sha(bytes)};
      }else copied++;
      writeFileSync(join(target,path),bytes,{flag:'wx'});
      lines.push(sha(bytes)+'  '+path);
    }
  }
  assert.equal(copied,198);
  assert.equal(Object.keys(changes).length,2);
  const next=lines.sort().join('\n')+'\n';
  writeFileSync(join(target,'SHA256SUMS'),next,{flag:'wx'});
  const sites=domains.map(d=>build(target,d,join(out,d)));
  for(const site of sites){
    const prior=main.sites.find(p=>p.domain===site.domain);
    const expected={...prior,inventory:sha(next),worker:site.worker};
    assert.deepEqual(site,expected);
    assert.notEqual(site.worker,prior.worker);
  }
  const report={version:1,use:'ONE_SITE_WITH_LEGACY_PEER',candidate,sourceInventory:pinned,
    inventory:sha(next),unchanged:copied,changes,sites,release:'HOLD',deploy:false,publicSigning:false};
  writeFileSync(join(out,'separate.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  return report;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.equal(process.argv.length,4,'Usage: node separate.mjs REVIEWED_PREVIEW NEW_DIRECTORY');
  const report=separate(process.argv[2],process.argv[3]);
  console.log(report.inventory,report.sites.map(row=>row.worker));
}
