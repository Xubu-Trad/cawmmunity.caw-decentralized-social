// Verify the menu, the selected model directions and size disclosures in an
// already built pair. No downloads. This does not score translated sentences.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import {catalog} from './assemble.mjs';
import {inventory} from './library.mjs';
const [root]=process.argv.slice(2);
const text=file=>readFileSync(join(root,file),'utf8');
const manifest=JSON.parse(text('build.json'));
const generated=text('cawmmunity.tech/public/room.js');
assert.equal(createHash('sha256').update(generated).digest('hex'),manifest.builds.tech.files['room.js']);
const definition=readFileSync(new URL('card.mjs',import.meta.url),'utf8');
const code=definition.slice(definition.indexOf('function pocketReader('),definition.indexOf('function cardChoice(')).trim();
assert(code.length>900&&generated.includes(code),'Reconcile the published reader implementation');
const tags=Object.keys(JSON.parse(readFileSync(new URL('../boards.json',import.meta.url))));
assert.equal(tags.length,29);
const known=inventory(catalog);
const bytes=Object.fromEntries(Object.entries(catalog.packs).map(([p,[type,list]])=>{
  assert([0,8].includes(type));
  assert.equal(list.filter(r=>r[0]==='model').length,1);
  return [p,list.reduce((s,[,id,n,h,length,pin])=>{
    assert.equal(known.get(h)[1],n);
    assert(Number.isSafeInteger(length)&&length>0&&/^[a-f0-9]{64}$/.test(pin));
    return s+n;
  },0)];
}));
assert(generated.includes('const reader=pocketReader('+JSON.stringify(bytes)+');'));
// No worker, cache or account is created. Run only the pure selection logic
// from this source tree, supplying stand-ins for the platform feature tests.
const reader=vm.runInNewContext(code+'\n pocketReader(bytes)',{
  bytes,window:{addEventListener(){}},document:{addEventListener(){}},Worker(){throw Error('No translation in this check')},crypto:{subtle:{}}
},{timeout:1000,codeGeneration:{strings:false,wasm:false}});
const id=c=>({fil:'tl',no:'nb',zh:'zh-Hans','zh-CN':'zh-Hans','zh-TW':'zh-Hant'}[c]||c);
const sources=['en',...Object.keys(bytes).filter(k=>k.endsWith('/en')).map(k=>k.split('/')[0])];
const targets=['en',...Object.keys(bytes).filter(k=>k.startsWith('en/')).map(k=>k.split('/')[1])];
const missing=tags.filter(c=>!sources.includes(id(c))||!targets.includes(id(c)));
let directs=0,via=0,website=0;
function inspect(a,b){
  const x=id(a),y=id(b),route=reader.pair(a,b);
  if(x===y||!sources.includes(x)||!targets.includes(y)){
    assert.equal(route,null);return false;
  }
  assert.equal(route.id,x+'/'+y);
  const expected=x==='en'||y==='en'?bytes[route.id]:bytes[x+'/en']+bytes['en/'+y];
  assert.equal(route.total,expected+catalog.engine[1]);
  assert.equal(route.mb,Math.ceil(route.total/1e6));
  return true;
}
for(const a of sources)for(const b of targets){
  if(inspect(a,b))a==='en'||b==='en'?directs++:via++;
}
for(const a of tags)for(const b of tags)if(inspect(a,b))website++;
for(const a of ['fil','zh-CN','zh-TW','zh','no','nn','sw','und','', 'unknown']){
  inspect(a,'en');inspect('en',a);
}
assert.deepEqual(missing,['sw']);
assert.equal(website,28*27);
assert.equal(directs,115);
assert.equal(targets.length,58);
assert.equal(sources.length,59);
assert.equal(reader.pair('ja','en').mb,41);
console.log(JSON.stringify({scope:'Local file and route checks only',revision:manifest.revision,files:known.size,
  userInterface:tags.length,missing,website,sources:sources.length,targets:targets.length,
  directions:directs+via,directs,via,jaToEn:reader.pair('ja','en').total}));
