// Assemble the two reviewed websites offline from the unmodified Reading 14 pair.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';

const [input,output,revision]=process.argv.slice(2);
assert(input && output && process.argv.length===5 && /^(?:preview|[0-9a-f]{40})$/.test(revision),
 'Use node build.mjs <Reading 14 pair> <fresh directory> <full GitHub revision or preview>');
const base=resolve(input), root=resolve(output), here=fileURLToPath(new URL('./',import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
function read(file,hash) {
  assert(lstatSync(file).isFile(),file);
  const b=readFileSync(file);
  if (hash) assert.equal(sha(b),hash,file);
  return b;
}
const asset=name=>read(join(here,name)).toString().replaceAll('\r\n','\n');
const write=(file,body)=>writeFileSync(file,body,{flag:'wx'});
const parent=JSON.parse(read(join(base,'release.json'),'2aa32ee9213486f14ea43a0c1f1f5a1623fb58372cecbf4a804b8ce442bf830d'));
assert.equal(parent.revision,'148703b922ededec378366c3839ecdc76b05b77a');
const edition='Reading 15 · The Outer Frame';
const stamp=edition+' · '+revision.slice(0,10)+' · 2026-12-17';
const release={edition,stamp,revision,base:parent.inventory,parentRevision:parent.revision,
  mode:'paired',publicTransactions:false,live:false,translations:'draft',sites:[],changed:[]};
const entries=read(join(base,'preview/SHA256SUMS'),parent.inventory).toString().trimEnd().split('\n');
assert.equal(entries.length,306);
const preview=join(root,'preview'), files=[];
mkdirSync(root);
mkdirSync(preview);
function replace(text,find,value) {
  assert.equal(text.split(find).length,2,find.slice(0,80));
  return text.replace(find,()=>value);
}
const old=join(base,'cawmmunity.tech','flock-api.mjs');
const previous=read(old,'4a42003b337cdfe8a6a0503ea29041255b9d7bee13a210d14058e44c1cb038d0').toString();
const access=asset('access.js');
const client=JSON.parse(asset('words.json'));
assert.equal(Object.keys(client).length,29);
for(const group of Object.values(client)) {
  assert.deepEqual(Object.keys(group),['tab.title','tab.notice','tab.continue','tab.guest']);
  assert(Object.values(group).every(x=>typeof x==='string'&&x.length>0&&!/[<>{}]/.test(x)));
}
// Reset older clients before reading their profile or accepting a mutation.
// This is a compatibility check only. Dispatch still supplies the identity.
// Public media and signed-out reads keep their original routes.
const patchAPI=replace(previous,'Cookie, X-CAW-View, X-CAW-Request','Cookie, X-CAW-View, X-CAW-Request, X-CAW-Page');
const hostAPI=replace(patchAPI,"    if (intent !== 'public' || request.method !== 'GET') {",
  "    if (intent !== 'public' && request.headers.get('X-CAW-Page') !== '15') {\n"+
  "      headers['X-CAW-Reset']='1';\n"+
  "      return fail('Refresh your profile first.',409);\n"+
  "    }\n    if (intent !== 'public' || request.method !== 'GET') {");
function between(text,start,end,body){
  const i=text.indexOf(start),j=text.indexOf(end,i+start.length);
  assert(i>=0&&j>i&&text.lastIndexOf(start)===i,start);
  return text.slice(0,i)+body+'\n'+text.slice(j);
}
function patch(name,text) {
  if (name.endsWith('.html')) text=text.replaceAll(parent.stamp,stamp);
  if(name==='i-social.js'){
    text=between(text,'  // Explicit visitor choice','  // Decode locally',access);
    assert(!text.includes('scope=choice.view'));
    assert(text.includes("credentials:view==='public'?'omit':'same-origin'"));
    // Even an account without a Journal name needs a native sign-out action.
    text=replace(text,`'<a href="#journal/profile" class="primary" data-msg="profile.create"></a>':signIn`,
      `'<a href="#journal/profile" class="primary" data-msg="profile.create"></a> <a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a>':signIn`);
  }
  if(name==='i18n.js'){
    const key='window.cawLanguage = startLanguage(messages);';
    text=replace(text,key,'for (const [lang,section] of Object.entries('+JSON.stringify(client)+')) Object.assign(messages[lang],section);\n  '+key);
  }
  if(name==='reading.js'){
    text=replace(text,'The frame follows each illustration.', 'The frame is a screen-edge ornament.');
    const start=text.indexOf('  // Mount a single engraving');
    const end=text.indexOf("  watchArt.observe(document.querySelector('#main')",start);
    assert(start>=0&&end>start);
    text=text.slice(0,start)+asset('display.js')+'\n'+text.slice(text.indexOf('\n',end)+1);
    assert(!text.includes('frameArtwork'));
  }
  if(name==='reading.css'){
    text=replace(text,'#folio-frame{position:absolute;z-index:6;','#folio-frame{position:fixed;z-index:14;');
    text=between(text,'/* Gilding follows the painting','html:not([data-reading]):not([data-frame=none]) #main .reader-banner {','');
    text=replace(text,'html #main :is(.scene,.reader-banner)>#folio-frame .plate{max-width:none;max-height:none}','');
    text=replace(text,'html[data-theme=ryoshi] #main .scene #folio-frame .plate{width:clamp(3rem,6vw,6.4rem)}','');
    text+='\n'+asset('display.css');
  }
  return text;
}
for (const {domain} of parent.sites) {
  mkdirSync(join(preview,domain));
  function add(name,bytes,changed=true) {
    const path=domain+'/'+name;
    if (changed) {
      if (name.endsWith('.js')) new Script(bytes.toString(),{filename:name});
      release.changed.push(path);
    }
    write(join(preview,path),bytes);
    files.push(sha(bytes)+'  '+path);
  }
  for (const line of entries) {
    const [digest,path]=line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const name=path.slice(domain.length+1);
    assert(/^[\w][\w.-]*$/.test(name));
    const before=read(join(base,'preview',path),digest);
    const data=/\.(html|css|js)$/.test(name)?Buffer.from(patch(name,before.toString())):before;
    add(name,data,!before.equals(data));
  }
}
const inventory=files.sort().join('\n')+'\n';
release.inventory=sha(inventory);
write(join(preview,'SHA256SUMS'),inventory);
for (const site of parent.sites) {
  const {domain,database,builder}=site;
  const original=join(base,domain), dest=join(root,domain);
  mkdirSync(dest);
  for (const dir of ['public','.openai',...(database?['drizzle']:[])]) mkdirSync(join(dest,dir));
  const manifest=read(join(original,'.openai/hosting.json'));
  assert.deepEqual(JSON.parse(manifest),database?{version:1,d1:'DB'}:{version:1});
  write(join(dest,'.openai/hosting.json'),manifest);
  write(join(dest,'build-worker.mjs'),read(join(original,'build-worker.mjs'),builder));
  if (database) {
    read(join(original,'flock-api.mjs'),'4a42003b337cdfe8a6a0503ea29041255b9d7bee13a210d14058e44c1cb038d0');
    write(join(dest,'flock-api.mjs'),hostAPI);
    release.changed.push(domain+'/flock-api.mjs');
    for (const [name,digest] of Object.entries({
      'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
      'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
    })) write(join(dest,name),read(join(original,name),digest));
  }
  for (const f of readdirSync(join(preview,domain)))
    write(join(dest,'public',f),read(join(preview,domain,f)));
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
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(stamp,release.inventory,...release.sites.map(s=>s.worker));
