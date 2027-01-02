// Incremental, paired build on the published Reading 17.4.14 files.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,readdirSync,mkdirSync,lstatSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import {hash} from '../notice.mjs';
import {unpackArt} from '../packed-art.mjs';
import {originalLanguage} from '../paired-catalogs.mjs';
import {page,client,source} from './insert.mjs';

const [folder,out,revision,date,mode,...extra]=process.argv.slice(2);
assert(!extra.length&&(!mode||mode==='--preferences'),'unexpected build option');
const preview=mode?await import('../preferences/patch.mjs'):null;
assert(/^[0-9a-f]{40}$/.test(revision)&&/^20\d\d-\d\d-\d\d$/.test(date));
const before=realpathSync(folder),target=resolve(out);
assert(!existsSync(target)&&target!==before,'use a new destination');
const read=f=>{assert(lstatSync(f).isFile());return readFileSync(f)};
const put=(f,b)=>writeFileSync(f,b,{flag:'wx'});
const make=p=>{mkdirSync(p);return p};
const prior=JSON.parse(read(join(before,'build.json')));
assert.equal(prior.after,'Reading 17.4.14 · First Light · ed91c06fcc · 2026-12-31');
assert.equal(prior.revision,'ed91c06fcc8ea7e60478434912baf625d6ccee86');
const result={before:prior.after,after:'Reading 17.4.19 · First Light · '+revision.slice(0,10)+' · '+date,
  revision,translations:prior.translations,builds:{}};
if(preview){
  result.after+=' · Local alpha preview';
  result.previewOnly=true;
}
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

for(const z of ['codes','tech']){
  const apex='cawmmunity.'+z,host=join(before,apex),baseline=prior.builds[z],root=make(join(target,apex));
  const from=join(host,'public'),pub=make(join(root,'public'));
  const shell=read(join(host,'build-worker.mjs'));
  assert.equal(hash(shell),baseline.builder);
  put(join(root,'build-worker.mjs'),shell);
  const local={project_id:'local-public-preview',...(z==='tech'?{d1:'DB'}:{})};
  put(join(make(join(root,'.openai')),'hosting.json'),JSON.stringify(local)+'\n');
  const home=['index.html',z==='codes'?'tech.html':'codes.html'];
  const names=readdirSync(from).sort();
  assert.deepEqual(names,Object.keys(baseline.files).sort());
  const allowed=new Set([...home,'i-social.js','reading.css',...preview?.files||[]]);
  for(const name of allowed)assert(names.includes(name),name);
  for(const name of names){
    const original=read(join(from,name));assert.equal(hash(original),baseline.files[name],name);
    let body=original;
    if(home.includes(name)){
      const tech=(z==='tech')===(name==='index.html');
      body=page(original.toString(),tech,result.before,result.after,date);
    }
    if(name==='i-social.js'){body=client(original.toString());new Script(body)}
    if(name==='reading.css')body=original.toString()+'\n'+source('question.css');
    if(preview?.files.includes(name)){
      body=preview.update(name,body.toString());
      if(name.endsWith('.js'))new Script(body);
    }
    assert.equal(hash(body)!==hash(original),allowed.has(name),name);
    put(join(pub,name),body);
  }
  const next={...baseline,previous:prior.revision};
  if(z==='tech'){
    const sourceDir=join(host,'drizzle'),migrations=make(join(root,'drizzle'));
    const migrationsList=['0000_flock.sql','0001_note_photos.sql','0002_lantern_tables.sql'];
    assert.deepEqual(readdirSync(sourceDir).sort(),migrationsList);
    for(const f of migrationsList)put(join(migrations,f),read(join(sourceDir,f)));
    const api=read(join(host,'flock-api.mjs'));
    assert.equal(hash(api),baseline.journal);
    put(join(root,'flock-api.mjs'),api);
  }
  execFileSync(process.execPath,['build-worker.mjs',apex],{cwd:root,stdio:'inherit'});
  const verified=packed(join(root,'dist/server/index.js'),pub);
  for(const name of names)assert.equal(verified.files[name]!==baseline.files[name],allowed.has(name),name);
  result.builds[z]={...next,...verified};
  console.log(apex,verified.size,'bytes',Object.keys(verified.files).length,'verified entries');
}
for(const f of new Set(['i-social.js','reading.css',...preview?.files||[]]))
  assert.equal(result.builds.tech.files[f],result.builds.codes.files[f]);
put(join(target,'build.json'),JSON.stringify(result,null,2)+'\n');
execFileSync(process.execPath,[join(import.meta.dirname,'../../transport/check.mjs'),'local',
  ...['codes','tech'].map(z=>join(target,'cawmmunity.'+z)),'86400',join(target,'local-transport.json')],{stdio:'inherit'});
console.log(result.after);
