// Rebuild from the verified Reading 15 pair, without changing the original.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Script} from 'node:vm';
import {patchClient,patchWorker} from './account-view.mjs';
const [src,out,revision]=process.argv.slice(2);
assert(src&&out&&process.argv.length===5&&/^(preview|[a-f0-9]{40})$/.test(revision));
const base=resolve(src),root=resolve(out),preview=join(root,'preview'),files=[];
const sha=b=>createHash('sha256').update(b).digest('hex');
function read(file,digest){
  assert(lstatSync(file).isFile(),file);
  const b=readFileSync(file);
  if(digest) assert.equal(sha(b),digest);
  return b;
}
const write=(file,b)=>writeFileSync(file,b,{flag:'wx'});
const parent=JSON.parse(read(join(base,'release.json')));
assert.equal(parent.revision,'dca612b60d669a2df8c2e0dcef2e405f3eacc25d');
assert.equal(parent.inventory,'3d0e68e6c6b5c0538027a0a8fe52a1548b7dcc784e68c8802a39151ebb1a6d1f');
const edition='Reading 16 · In Clear Light',stamp=edition+' · '+revision.slice(0,10)+' · 2026-12-18';
const release={edition,stamp,revision,base:parent.inventory,parentRevision:parent.revision,
  mode:'paired',publicTransactions:false,live:false,translations:'draft',sites:[],changed:[]};
const entries=read(join(base,'SHA256SUMS'),parent.inventory).toString().trimEnd().split('\n');
assert.equal(entries.length,306);
const shade=readFileSync(new URL('light.css',import.meta.url),'utf8').replaceAll('\r\n','\n');
mkdirSync(root);mkdirSync(preview);
for(const site of parent.sites){
  const {domain,database,builder}=site;
  assert(['cawmmunity.codes','cawmmunity.tech'].includes(domain));
  const old=join(base,domain),dest=join(root,domain);
  mkdirSync(dest);mkdirSync(join(preview,domain));
  for (const dir of ['public','.openai',...(database?['drizzle']:[])])mkdirSync(join(dest,dir));
  const manifest=read(join(old,'.openai/hosting.json'));
  assert.deepEqual(JSON.parse(manifest),database?{version:1,d1:'DB'}:{version:1});
  write(join(dest,'.openai/hosting.json'),manifest);
  write(join(dest,'build-worker.mjs'),read(join(old,'build-worker.mjs'),builder));
  if(database){
    const api=read(join(old,'flock-api.mjs')).toString();
    write(join(dest,'flock-api.mjs'),patchWorker(api));
    release.changed.push(domain+'/flock-api.mjs');
    for(const [name,digest] of Object.entries({
      'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
      'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
    })) write(join(dest,name),read(join(old,name),digest));
  }
  for(const row of entries){
    const [digest,path]=row.split('  ');
    if(!path.startsWith(domain+'/'))continue;
    const name=path.slice(domain.length+1);
    assert(/^[\w][\w.-]*$/.test(name));
    const before=read(join(old,'public',name),digest);
    let data=before;
    if (name==='reading.css') data=Buffer.from(before+'\n'+shade);
    if (name==='i-social.js') data=Buffer.from(patchClient(before.toString()));
    if (name.endsWith('.html')) data=Buffer.from(before.toString().replaceAll(parent.stamp,stamp));
    if(!data.equals(before)){
      release.changed.push(path);
      if(name.endsWith('.js')) new Script(data.toString(),{filename:name});
    }
    write(join(preview,path),data);
    write(join(dest,'public',name),data);
    files.push(sha(data)+'  '+path);
  }
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dest});
  const worker=read(join(dest,'dist/server/index.js'));
  const script=worker.toString();
  for (const line of files) {
    const [digest,path]=line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const data=read(join(preview,path),digest);
    assert(script.includes(data.toString('base64')),path);
  }
  assert.equal(script.includes('oai-authenticated-user-id'),Boolean(database));
  assert.equal(script.includes('X-CAW-Request'),Boolean(database));

  for (const name of ['index.html',database?'codes.html':'tech.html']) {
    const body=read(join(dest,'public',name)).toString();
    assert(body.includes(stamp)&&!body.includes(parent.stamp));
  }
  const scoped=files.filter(line=>line.split('  ')[1].startsWith(domain+'/'));
  const names=readdirSync(join(dest,'public'));
  assert.deepEqual(scoped.map(line=>line.split('  ')[1].split('/')[1]).sort(),names.sort());
  const list=scoped.join('\n')+'\n';
  const inventoryFile='SHA256SUMS.'+domain;
  write(join(preview,inventoryFile),list);
  release.sites.push({...site,assets:scoped.length,bytes:names.reduce((n,f)=>n+read(join(dest,'public',f)).length,0),
    inventory:sha(list),inventoryFile,worker:sha(worker)});
}
assert.equal(new Set(release.sites.map(site=>site.inventory)).size,2);
assert.equal(release.sites.reduce((n,site)=>n+site.assets,0),files.length);
const inventory=files.sort().join('\n')+'\n';release.inventory=sha(inventory);write(join(preview,'SHA256SUMS'),inventory);
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(stamp,release.inventory,...release.sites.map(s=>s.worker));
