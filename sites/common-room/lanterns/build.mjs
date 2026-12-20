// Rebuild the gallery on the same HSTS worker and Journal implementation.
// Usage: node build.mjs BASELINE_PAIR NEW_OUTPUT_DIR FULL_SOURCE_REVISION
import {readFileSync,writeFileSync,mkdirSync,readdirSync,statSync,lstatSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {artwork,themes,locations} from './catalog.mjs';
import {gallery,journal,scenes,motion} from './integrate.mjs';
const here=import.meta.dirname,images=join(here,'art');
const [input,output,revision]=process.argv.slice(2);
assert(input && output && /^[0-9a-f]{40}$/.test(revision)&&process.argv.length===5,'Give the verified base pair, new output and 40-character source revision.');
const oldRoot=realpathSync(input),target=resolve(output);
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>{assert(lstatSync(p).isFile(),p);return readFileSync(p)};
const sha=p=>hash(read(p));
const directory=p=>{mkdirSync(p,{mode:0o700});assert.equal(realpathSync(p),p);return p};
const store=(p,bytes)=>writeFileSync(p,bytes,{flag:'wx',mode:0o600});
const record=(p,obj)=>store(p,JSON.stringify(obj,null,2)+'\n');
const pinned=JSON.parse(read(join(here,'../transport/verified-package.json')));
const siteKeys=['codes','tech'];
const before='Reading 17.2 · The Common Room · c8680c268f · 2026-12-20';
const after='Reading 17.3 · Night Gallery · '+revision.slice(0,10)+' · 2026-12-20';
const result={before,after,revision,builds:{}};
const routeMap=Object.fromEntries(themes.map(theme=>[theme,Object.fromEntries(
  locations.map(dest=>[dest,artwork(theme,dest)+'.webp']))]));
const files=Object.values(routeMap).flatMap(theme=>Object.values(theme));
assert.equal(files.length,17*48);
const wanted=new Set(files);
assert.equal(wanted.size,files.length,'reused banner path');
assert(readdirSync(images).every(name=>wanted.has(name)),'unexpected gallery file');
const patches={tools:gallery,scenes,motion,journal};
function getPacked(worker){
  const s=worker.toString();
  const start='const files = new Map(';
  const part=s.indexOf(start);
  assert(part>=0);
  return new Map(JSON.parse(s.slice(part+start.length,s.indexOf(');\nexport default',part))));
}
function verifyBytes(packed,folder){
  const entries=readdirSync(folder).sort();
  assert.deepEqual([...packed.keys()].sort(),entries.map(n=>'/'+n));
  for(const name of entries){
    const [type,str,compressed]=packed.get('/'+name);
    const bytes=Buffer.from(str,'base64');
    assert((compressed?gunzipSync(bytes):bytes).equals(read(join(folder,name))),name);
    if(name.endsWith('.webp'))assert.equal(type,'image/webp');
  }
}
function rewrite(name,text){
  const script=/^(i-)?(tools|scenes|motion|journal)\.js$/.exec(name);
  if(script){
    const code=patches[script[2]](text,!!script[1]);
    new Script(code,{filename:name});
    return code;
  }
  if(!name.endsWith('.html'))return text;
  if(!['reference.html','technical.html','index.html','codes.html','tech.html'].includes(name))return text;
  if(name!=='reference.html'&&name!=='technical.html'){
    assert.equal(text.split(before).length,4,name+' version anchors');
    text=text.replaceAll(before,after);
  }
  const gate='<link rel="stylesheet" href="gallery.css">';
  assert.equal(text.split('</head>').length,2);
  text=text.replace('</head>','  '+gate+'\n</head>');
  // The companion artwork may also be fetched by the HTML preload scanner.
  // Start the correct bridge even with JS disabled.
  text=text.replace(/(<a class="passage"[^>]*>[\s\S]*?<img [^>]*?src=")(?:codes|tech)-vale\.webp"/,
    (_,lead)=>lead+(text.includes('src="tech-vale.webp" fetchpriority="high"')?'plate-vale-35.webp':'plate-vale-36.webp')+'"');
  return text;
}
directory(target);
record(join(target,'illustrations.json'),routeMap);
for(const key of siteKeys) {
  const host='cawmmunity.'+key,old=join(oldRoot,host);
  const base=join(old,'public');
  const dir=directory(join(target,host)),pub=directory(join(dir,'public'));
  const previous=join(old,'dist/server/index.js');
  assert.equal(sha(previous),pinned[key]['dist/server/index.js'].after);
  assert.equal(sha(join(old,'build-worker.mjs')),pinned[key]['build-worker.mjs'].after);
  verifyBytes(getPacked(read(previous)),base);
  const sourceFiles=['build-worker.mjs','.openai/hosting.json'];
  directory(join(dir,'.openai'));
  if(key==='tech'){
    assert.equal(sha(join(old,'flock-api.mjs')),'5ab6a21fac82d2c3fcb59619639a4b52558f2c77d82585b1fb25150955f789ed');
    directory(join(dir,'drizzle'));
    sourceFiles.push('flock-api.mjs',...readdirSync(join(old,'drizzle')).map(n=>'drizzle/'+n));
  }
  for(const n of sourceFiles)store(join(dir,n),read(join(old,n)));
  for (const file of readdirSync(base).sort()){
    if(file.endsWith('.webp')) {
      if(!wanted.has(file)&&!/^crown-(3[6-9]|4[0-8])\.webp$/.test(file)) continue;
      if(lstatSync(join(images,file),{throwIfNoEntry:false}))continue;
    }
    const b=read(join(base,file));
    store(join(pub,file),/\.(?:js|html)$/.test(file)?rewrite(file,b.toString()):b);
  }
  const all=new Set();
  for(const name of wanted){
    if(lstatSync(join(images,name),{throwIfNoEntry:false})){
      const img=read(join(images,name));
      assert(img.slice(0,4).toString()==='RIFF'&&img.slice(8,12).toString()==='WEBP'&&img.readUInt32LE(4)+8===img.length);
      store(join(pub,name),img);
    }
    assert(!all.has(sha(join(pub,name))),'duplicate gallery bytes '+name);
    all.add(sha(join(pub,name)));
  }
  store(join(pub,'gallery.css'),read(join(here,'gallery.css')));
  for (const name of readdirSync(pub).filter(n=>n.endsWith('.html'))) {
    for(const match of read(join(pub,name)).toString().matchAll(/(?:src|href)="([\w.-]+\.(?:webp|css|js))"/g))
      assert(lstatSync(join(pub,match[1])).isFile(),name+' '+match[1]);
  }
  execFileSync(process.execPath,['build-worker.mjs',host],{cwd:dir,stdio:'inherit'});
  const worker=join(dir,'dist/server/index.js'), size=statSync(worker).size;
  assert(size<32*1024*1024,host+' worker is over the 32 MiB budget');
  verifyBytes(getPacked(read(worker)),pub);
  const manifest=Object.fromEntries(readdirSync(pub).sort().map(n=>[n,sha(join(pub,n))]));
  result.builds[key]={previous:sha(previous),worker:sha(worker),size,banners:all.size,
    builder:sha(join(dir,'build-worker.mjs')),files:manifest};
  if(key==='tech')result.builds[key].journal=sha(join(dir,'flock-api.mjs'));
}
record(join(target,'build.json'),result);
execFileSync(process.execPath,[join(here,'../transport/check.mjs'),'local',
  ...siteKeys.map(k=>join(target,'cawmmunity.'+k)),'86400',join(target,'local-transport.json')],{stdio:'inherit'});
console.log(after,files.length,'unique banner locations per project');
