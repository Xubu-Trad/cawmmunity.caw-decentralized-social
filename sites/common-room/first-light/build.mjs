// Node 24. Read a paired 17.3 public tree and produce two fresh offline projects.
// Never copy provider credentials, Git checkouts or database contents to the pair.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,readdirSync,mkdirSync,lstatSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import {hash,withNotice} from './notice.mjs';
import {lightReader,firstChoice} from './languages.mjs';
import {page,edition,boardGuide,stableReading,keepShade} from './pages.mjs';
import {updateSocial} from './social.mjs';
import {updateJournal} from './journal.mjs';
import {quickReading,refreshControls,refreshReader} from './visit.mjs';
import {activityReads,activityNav,activityClient,activityMenu,activityThread} from './streams.mjs';
import {installLibrary} from './local-reader/library.mjs';
import {makeReader,catalog} from './local-reader/assemble.mjs';
import {threadReads,threadClient,threadShelf} from './threads.mjs';
import {readingTools} from './local-reader/card.mjs';
import {profileReads,profileReader,translateProse,closeQuote} from './folios.mjs';
import {packWorker,unpackArt} from './packed-art.mjs';
import {readGallery,includeGallery} from './art-library.mjs';
import {expanded,moving} from './scenes8.mjs';
import {pairedCatalogs,originalLanguage,retainOpenTabs} from './paired-catalogs.mjs';

import {paletteDirection} from './palette.mjs';
import {themeCompass} from './compass.mjs';
import {coverPlan,checkPlacement} from './gallery-plan.mjs';

const [src,dst,rev,date,...args]=process.argv.slice(2);
assert(src && dst && /^(preview|[a-f0-9]{40})$/.test(rev) && /^\d{4}-\d{2}-\d{2}$/.test(date),
 'node build.mjs INPUT_PAIR NEW_DIRECTORY preview|SOURCE_REVISION YYYY-MM-DD [--on-demand=NAME[,NAME]]');
const here=import.meta.dirname,source=realpathSync(src),target=resolve(dst);
const optional=coverPlan(args);
const gallery=readGallery(join(here,'gallery'),'e521fe9a22750001f359a1c741353b3cbe9668b7',optional);
const dir=p=>{assert(lstatSync(p).isDirectory(),p);return p};
const make=p=>{mkdirSync(p,{mode:0o700});return dir(p)};
const read=p=>{assert(lstatSync(p).isFile(),p);return readFileSync(p)};
const data=name=>read(join(here,name)).toString();
const json=name=>JSON.parse(data(name));
const put=(file,b)=>writeFileSync(file,b,{flag:'wx',mode:0o600});
const pins=json('../lanterns/results/build.json');
const result={before:pins.after,after:'Reading 17.4.13 · First Light · '+rev.slice(0,10)+' · '+date,
  revision:rev,translations:'draft',builds:{}};
const keys=['codes','tech'];
assert.equal(pins.revision,'54cef3a836741f0147a3e4913348fc06e13038d3');
assert(!existsSync(target),'Output must be new');
make(target);

function packed(file,pub){
  const code=read(file);
  assert(code.length<32*1024*1024,'Worker exceeds the hosting budget');
  const text=code.toString(),marker='const files = new Map(';
  assert.equal(text.split(marker).length,2);
  const start=text.indexOf(marker)+marker.length,end=text.indexOf(');\nexport default',start);
  assert(end>start);
  const entries=JSON.parse(text.slice(start,end)),lookup=new Map(entries);
  assert.equal(entries.length,lookup.size);
  const files=readdirSync(pub).sort();
  assert.deepEqual([...lookup.keys()].sort(),files.map(f=>'/'+f));
  const manifest={};
  for(const name of files){
    const [type,value,gz,length]=lookup.get('/'+name);
    assert.equal(gz===2,name.endsWith('.webp'),name);
    const raw=gz===2?Buffer.from(unpackArt(value,length)):Buffer.from(value,'base64');
    const bytes=gz===3?originalLanguage(lookup,name,value,length,gunzipSync):gz===1?gunzipSync(raw):raw;
    assert(bytes.equals(read(join(pub,name))),name);
    if(name.endsWith('.json'))assert(type.startsWith('application/json'));
    if(name.endsWith('.webp'))assert.equal(type,'image/webp');
    manifest[name]=hash(bytes);
  }
  return {size:code.length,worker:hash(code),files:manifest};
}

// Only the separate, same-origin language worker may run a pinned WASM file.
// Its connection policy, like the page, is limited to the site itself.
function readerPolicy(input){
  const source=installLibrary(input.toString(),catalog);
  const at="    if(type.startsWith('text/html'))headers['Content-Security-Policy']=policy[doc];";
  const rule="default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
  assert.equal(source.split(at).length,2);
  return Buffer.from(source.replace(at,()=>at+
    "\n    if(doc==='/local-reader.js')headers['Content-Security-Policy']="+JSON.stringify(rule)+";"));
}
assert.equal(catalog.engine[1],4960506);
const sizes=Object.fromEntries(Object.entries(catalog.packs)
  .map(([leg,[,files]])=>[leg,files.reduce((n,p)=>n+p[2],0)]));
const script={
  'i-tools.js':s=>themeCompass(paletteDirection(expanded(s,true))),
  'i-scenes.js':s=>expanded(s),
  'i-motion.js':moving,
  'room.js':s=>readingTools(quickReading(translateProse(keepShade(firstChoice(s)))),sizes),
  'reading.js':s=>threadShelf(activityMenu(stableReading(s))),
  'i-social.js':s=>threadClient(activityClient(refreshControls(profileReader(updateSocial(s))))),
  'i-veil.js':s=>closeQuote(activityThread(s)),
  'i-journal.js':s=>activityNav(boardGuide(s)),
  'edition.js':edition
};
for(const key of keys){
  const host='cawmmunity.'+key,baseline=pins.builds[key];
  const old=dir(existsSync(join(source,host))?join(source,host):join(dir(join(source,key)),'.sites-checkout'));
  const inputs=dir(join(old,'public')),root=make(join(target,host));
  const pub=make(join(root,'public'));
  const initial=read(join(old,'build-worker.mjs'));
  assert.equal(hash(initial),baseline.builder);
  // A local placeholder is never suitable for a saved Site.
  const meta={project_id:'local-public-preview',...(key==='tech'?{d1:'DB'}:{})};
  put(join(make(join(root,'.openai')),'hosting.json'),JSON.stringify(meta)+'\n');
  const names=readdirSync(inputs).sort();
  assert.deepEqual(names,Object.keys(baseline.files).sort());
  const previous={};
  for(const file of names){
    const b=read(join(inputs,file));
    previous[file]=withNotice(key,file,b,baseline.files[file]);
  }
  const notices=optional.length?json('gallery-notice.json'):null;
  const reader=lightReader(previous['i18n.js'].toString(),json('labels.json'),json('boards.json'),data('choice.js'),notices);
  const generated=retainOpenTabs(reader,json('catalogs-1748.json'));
  const builder=pairedCatalogs(includeGallery(packWorker(key==='tech'?readerPolicy(initial):initial),gallery),generated);
  put(join(root,'build-worker.mjs'),builder);
  const home=['index.html',key==='codes'?'tech.html':'codes.html'];
  for(const name of Object.keys(gallery.core))assert(!Object.hasOwn(previous,name),name);
  const next={...previous,...gallery.core,'i18n.js':generated.runtime,'first-light.css':data('first-light.css'),
    ...generated.prior,...generated.assets};
  if(key==='tech')next['local-reader.js']=makeReader();
  for(const file of home){
    const old=previous[file].toString();
    next[file]=page(old,rev,date);
    const policy=s=>s.match(/<meta http-equiv="Content-Security-Policy" content="[^"]+">/)[0];
    const rule=policy(old),guide=old.includes('data-entrance="codes"');
    const expected=guide?rule.replace("connect-src https:","connect-src 'self' https:"):rule;
    assert.equal(policy(next[file]),expected);
    assert(/; connect-src 'self'[ ;]/.test(expected),'same-origin language reads');
    assert.equal(next[file].split(result.after).length,4);
    for(const key of ['gate.recovery27','gate.exercise27','gate.roadmap27','gate.reviewPrivate','gate.reviewSolo','gate.reviewGroup','gate.reviewHeld','gate.how','door.news','door.checks'])
      assert.equal(next[file].split('data-msg="'+key+'"').length,2);
  }
  for(const [name,operation] of Object.entries(script))next[name]=operation(previous[name].toString());
  const art=new Set();
  for(const [name,value] of Object.entries(next)){
    if(name.endsWith('.js'))new Script(value.toString(),{filename:name});
    if(name.endsWith('.webp')){
      assert.equal(hash(value),baseline.files[name]??hash(gallery.core[name]));
      art.add(hash(value));
    }
    put(join(pub,name),value);
  }
  assert.equal(Object.keys(generated.assets).length,28);
  assert.equal(Object.keys(generated.prior).length,56);
  checkPlacement(gallery,json('gallery/gallery.json'),baseline.files,art,optional);
  const mark={previous:baseline.worker,builder:hash(builder),banners:baseline.banners,protectedImages:829,
    additionalImages:Object.keys(gallery.core).length,additionalScenes:gallery.groups.reduce((n,g)=>n+g.parts.length,0),
    gallery:gallery.revision,...(optional.length?{onDemandCovers:optional}:{}),
    priorLanguages:Object.keys(generated.prior).sort(),
    readerBytes:Buffer.byteLength(generated.runtime),largestLanguage:Math.max(...Object.values(generated.index).map(x=>x?.size||0))};
  if(key==='tech'){
    const migrations={
      '0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
      '0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
    };
    const schema=dir(join(old,'drizzle'));
    const out=make(join(root,'drizzle'));
    assert.deepEqual(readdirSync(schema).sort(),Object.keys(migrations));
    for(const [file,pin] of Object.entries(migrations)){
      const b=read(join(schema,file));
      assert.equal(hash(b),pin);
      put(join(out,file),b);
    }
    const worker=read(join(old,'flock-api.mjs'));
    assert.equal(hash(worker),baseline.journal);
    const oldApi=updateJournal(worker.toString());
    const api=threadReads(activityReads(profileReads(oldApi)));
    const start="      const q = url.searchParams, board = q.get('board')";
    const stop="    if (request.method !== 'POST')";
    const stable=text=>[text.slice(0,text.indexOf(start)),text.slice(text.indexOf(stop))];
    assert(api.includes(start)&&api.includes(stop));
    assert.deepEqual(stable(api),stable(oldApi),'Only change the public read projection');
    const extra=refreshReader(api);
    assert.equal(extra.slice(extra.indexOf(stop)),oldApi.slice(oldApi.indexOf(stop)));
    put(join(root,'flock-api.mjs'),extra);
    mark.journal=hash(extra);
  }
  execFileSync(process.execPath,['build-worker.mjs',host],{cwd:root,stdio:'inherit'});
  const verified=packed(join(root,'dist/server/index.js'),pub);
  for(const name of names)if(!home.includes(name)&&name!=='i18n.js'&&!Object.hasOwn(script,name))
    assert.equal(verified.files[name],baseline.files[name],name);
  result.builds[key]={...mark,...verified};
  console.log(host,'reader',mark.readerBytes,'largest additional language',mark.largestLanguage,'bytes');
}
const {tech,codes}=result.builds;
for(const name of Object.keys(tech.files))if(name.startsWith('words-')||
  ['first-light.css','i18n.js',...Object.keys(script)].includes(name))
  assert.equal(codes.files[name],tech.files[name],name);
put(join(target,'build.json'),JSON.stringify(result,null,2)+'\n');
execFileSync(process.execPath,[join(here,'../transport/check.mjs'),'local',
  ...keys.map(k=>join(target,'cawmmunity.'+k)),'86400',join(target,'local-transport.json')],{stdio:'inherit'});
console.log(result.after);
