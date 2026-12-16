// Build presentation-only updates from the deployed English substrate or
// independent revisions of the two held reading previews. No network operations.
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {decorate,messages} from './pages.mjs';
import {gallery,scenery,kingAssets} from './king.mjs';
import {art} from './art.mjs';
import {build as readingWorker,sha} from '../reading/host.mjs';
import {checkReadingSource} from '../reading/availability.mjs';
import {stageLanguageLinks} from '../reader-review/separate.mjs';
const sites=fileURLToPath(new URL('../',import.meta.url));
const load=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const [mode,src,out,revision,...rest]=process.argv.slice(2);
const paired=mode==='paired', reading=paired||mode==='first';
if(!revision||rest.length||!(reading||mode==='english')||!/^[0-9a-f]{40}$/.test(revision))
  throw Error('Usage: build.mjs english|first|paired BASE_DIRECTORY NEW_OUTPUT SOURCE_REVISION');
const root=resolve(out);
const manifest=readFileSync(reading?join(src,'SHA256SUMS'):join(sites,'SHA256SUMS'));
assert.equal(sha(manifest),reading?'f07ebb6d1ae07387f96969d0b1b3648eae871c6efc75bbb3fd22e8d4e35ddb6f':'22390cc24760673a5b89c6c139c2768caed5d1ec060369af33f308948c5a93d9');
const release={edition:reading?'Reading 7':'UI 1.1',mode,revision,base:sha(manifest),release:'HOLD',publicTransactions:false,live:false,sites:[]};
// File previews have opaque origins. Use the checked-in CAW seal for the
// mask in all editions, so even local copies need no additional image fetch.
const seal=readFileSync(join(src,'cawmmunity.tech','mark.svg'));
assert.equal(sha(seal),'28d42c79683aa9115c0365ef79baf04c4f04d07f32ea55a07497067d51fa2431');
const css='\n'+art()+'\n:root{--caw-seal:url("data:image/svg+xml;base64,'+
  seal.toString('base64')+'")}\n'+load('gate.css');
const js='\n'+load('gate.js');
const write=(f,d)=>writeFileSync(f,d,{flag:'wx'});
const preview=join(root,'preview');
mkdirSync(root);mkdirSync(preview);
const domains=['cawmmunity.codes','cawmmunity.tech'];
for (const domain of domains)mkdirSync(join(preview,domain));
const lines=[],changed=[];
for (const line of String(manifest).trimEnd().split('\n')){
  const m=/^([0-9a-f]{64})  ((cawmmunity\.(?:codes|tech))\/([a-z0-9][\w.-]+))$/.exec(line);
  assert(m,line);
  const [,pin,key,domain,name]=m;
  const bytes=readFileSync(join(src,key));
  assert.equal(sha(bytes),pin,key);
  let next=bytes;
  const isMain=name==='index.html' || ['tech.html','codes.html'].includes(name);
  if(isMain){
    const guide=name==='index.html'?domain.endsWith('codes'):name==='codes.html';
    next=Buffer.from(decorate(String(bytes),{revision,guide,reading}));
  }else if(name===(reading?'i-tools.js':'tools.js')){
    next=Buffer.from(gallery(String(bytes),reading)+(reading?'':js));
  }else if(name===(reading?'i-scenes.js':'scenes.js'))next=Buffer.from(scenery(String(bytes)));
  else if(name===(reading?'reading.css':'motion.css'))next=Buffer.concat([bytes,Buffer.from(css)]);
  else if(!reading && (name==='journal.js' || name==='social.js')){
    // These prompts belong to the current post or room. Keep them in the
    // reading order without nesting page-level landmarks inside the board.
    const code=String(bytes),n=name==='journal.js'?2:1;
    const tag='<aside class="reader-aside">';
    assert.equal(code.split(tag).length,n+1);
    assert.equal(code.split('</aside>').length,n+1);
    next=Buffer.from(code.replaceAll(tag,'<div class="reader-aside" role="note">')
      .replaceAll('</aside>','</div>'));
  }
  else if(reading && name==='reading.js')next=Buffer.concat([bytes,Buffer.from(js)]);
  else if(reading && name==='i18n.js'){
    const code=messages(String(bytes));
    next=Buffer.from(paired?code:stageLanguageLinks(code));
  }
  checkReadingSource(key,next);
  if(!next.equals(bytes))changed.push(key);
  write(join(preview,key),next);
  lines.push(sha(next)+'  '+key);
}
assert.equal(changed.length,14);
assert.equal(lines.length,reading?200:151);
for(const domain of domains)for(const [file,pin] of Object.entries(kingAssets)){
  const bytes=readFileSync(new URL(file,import.meta.url));
  assert.equal(sha(bytes),pin);
  write(join(preview,domain,file),bytes);
  lines.push(pin+'  '+domain+'/'+file);
  changed.push(domain+'/'+file);
}
const list=lines.sort().join('\n')+'\n';
release.inventory=sha(list);release.changed=changed.sort();
write(join(preview,'SHA256SUMS'),list);
function classic(domain){
  const dst=join(root,domain),db=domain.endsWith('tech');
  mkdirSync(dst);
  for (const name of ['.openai','public',...(db?['drizzle']:[])])mkdirSync(join(dst,name));
  write(join(dst,'.openai/hosting.json'),JSON.stringify({version:1,...(db?{d1:'DB'}:{})})+'\n');
  const fixed={'build-worker.mjs':'38f60ad1fbc2b4809f9a81d19362b276747ec9674ab3759c0ed061048a9600d2',
    'flock-api.mjs':'3fc91ccc4e100846d8cf290a1a8289059a8ef62cf0bb1db33e144fdbbfb11c94',
    'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
    'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'};
  for(const [f,pin] of Object.entries(fixed)){
    if(!db && f!=='build-worker.mjs')continue;
    const bytes=readFileSync(join(sites,f));
    assert.equal(sha(bytes),pin,f);
    write(join(dst,f),bytes);
  }
  const entries=readdirSync(join(preview,domain));
  for(const file of entries)write(join(dst,'public',file),readFileSync(join(preview,domain,file)));
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dst});
  const worker=readFileSync(join(dst,'dist/server/index.js'));
  assert.equal(worker.includes('oai-authenticated-user-id'),db);
  return {domain,inventory:release.inventory,assets:entries.length,worker:sha(worker),builder:fixed['build-worker.mjs'],
    database:db?'DB':null,upgradedSchema:false,fixture:false,publicTransactions:false};
}
for(const domain of domains){
  if(!reading){release.sites.push(classic(domain));continue}
  // First reconstruct the parent unchanged with the pinned R6 builder.
  // Only the checked public files above and two new WebPs may differ.
  const dir=join(root,domain);
  const parent=readingWorker(src,domain,dir);
  const files=readdirSync(join(preview,domain));
  assert.equal(files.length,parent.assets+2);
  for(const name of files)writeFileSync(join(dir,'public',name),readFileSync(join(preview,domain,name)));
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dir});
  const worker=readFileSync(join(dir,'dist/server/index.js'));
  assert.equal(sha(readFileSync(join(dir,'build-worker.mjs'))),parent.builder);
  release.sites.push({...parent,worker:sha(worker),inventory:release.inventory,assets:files.length});
}
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(JSON.stringify(release));
