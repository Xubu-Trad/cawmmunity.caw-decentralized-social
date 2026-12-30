// node --test gallery.test.mjs with CAW_TECH pointed to a paired build.
// No actual network or account. Test through the exported request handler.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {artShelf,readGallery} from './art-library.mjs';
import {coverPlan,checkPlacement} from './gallery-plan.mjs';

const at=join(import.meta.dirname,'gallery');
const base=process.env.CAW_TECH;
const revision='e521fe9a22750001f359a1c741353b3cbe9668b7';
const book=readGallery(at,revision);
const url='https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/'+
  revision+'/sites/common-room/first-light/gallery/';
const group=book.groups[0];
const good=readFileSync(join(at,group.pack));
const hash=b=>createHash('sha256').update(b).digest('hex');
const original=globalThis.fetch;
const index=JSON.parse(readFileSync(join(at,'gallery.json')));
const build=base&&JSON.parse(readFileSync(join(base,'..','build.json')));
const choices=build?.builds.tech.onDemandCovers??[];
if(build)assert.deepEqual(choices,build.builds.codes.onDemandCovers??[]);
const shipping=readGallery(at,revision,choices);
const packs=new Map(shipping.groups.map(g=>[url+g.pack,g]));
const changed=(bytes)=>{const b=Buffer.from(bytes);b[36]^=1;return b};
function blocked(t,replacement,cache=null){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'caches');
  globalThis.fetch=replacement;
  Object.defineProperty(globalThis,'caches',{configurable:true,value:cache});
  t.after(()=>{
    globalThis.fetch=original;
    if(prior)Object.defineProperty(globalThis,'caches',prior);else delete globalThis.caches;
  });
}
function shelf(){
  const {read,names}=artShelf(book.groups,revision),item=names.values().next().value;
  return ()=>read(item,'cawmmunity.tech');
}
test('Blocked, redirected, truncated, altered or oversized bytes are never displayed or cached',async t=>{
  const cache={default:{match:async()=>null,put:async()=>{stores++}}};
  let stores=0;
  let next;
  blocked(t,()=>next(),cache);
  for(const fail of [
    ()=>{throw Error('unavailable')},()=>new Response(null),
    ()=>new Response(good,{status:403}),()=>new Response(good,{status:206}),
    ()=>Object.defineProperty(new Response(good),'redirected',{value:true}),
    ()=>new Response(good,{headers:{'content-length':String(good.length-1)}}),
    ()=>new Response(changed(good)),()=>new Response(good.subarray(1)),
    ()=>new Response(Buffer.concat([good,Buffer.of(0)])),
    ()=>new Response(new ReadableStream({start(c){c.enqueue(good);c.error(new Error('connection ended'))}}))
  ]){
    next=fail;
    assert.equal(await shelf()(),null);
  }
  assert.equal(stores,0);
});
test('Reject altered cache hits. Retry from the pin and accept a verified cache with the source off',async t=>{
  let cached=changed(good),requests=0,puts=0;
  const key='https://cawmmunity.tech/.caw-art/'+group.sha;
  const cache={default:{
    async match(url){assert.equal(url,key);return new Response(cached)},
    async put(url,response){
      assert.equal(url,key);puts++;
      cached=Buffer.from(await response.arrayBuffer());
    }
  }};
  blocked(t,async uri=>{requests++;assert.equal(uri,url+group.pack);return new Response(good)},cache);
  const read=shelf();
  const first=await read();assert.equal(first.length,group.parts[0][2]);
  first[0]^=1;
  assert.equal(hash(cached),group.sha);
  assert.deepEqual(await read(),await shelf()());
  assert.equal(requests,1);
  assert.equal(puts,1);
});
test('A wholly optional collection needs only a catalogue. All covers and scenes retain their published bytes',async t=>{
  const remote=readGallery(at,revision,['roseglass','northlight']);
  assert.deepEqual(Object.keys(remote.core),[]);
  assert.equal(remote.groups.length,16);
  assert(Buffer.byteLength(JSON.stringify(remote.groups))<10000);
  const {names,read}=artShelf(remote.groups,revision);
  assert.equal(names.size,96);
  const lookup=new Map(remote.groups.map(g=>[url+g.pack,g.pack]));
  blocked(t,async uri=>{
    assert(lookup.has(uri));
    return new Response(readFileSync(join(at,lookup.get(uri))));
  });
  const index=Object.values(JSON.parse(readFileSync(join(at,'gallery.json')))).flatMap(x=>x.members);
  for(const [file,size,digest] of index){
    const item=names.get('/'+file);
    assert(/^\/(?:tech-vale|codes-vale|scene-vale10|leaf-vale-9)\.webp$/.test(item.fallback));
    const bytes=await read(item,'cawmmunity.tech');
    assert.equal(bytes.byteLength,size);
    assert.equal(hash(bytes),digest);
  }
});
test('All 96 stills are unique and correct. Eight local covers have 88 distinct companions',()=>{
  const entries=Object.values(JSON.parse(readFileSync(join(at,'gallery.json')))).flatMap(x=>x.members);
  assert.equal(entries.length,96);
  assert.equal(new Set(entries.map(x=>x[2])).size,96);
  assert.equal(new Set(entries.map(x=>x[0])).size,96);
  assert.equal(Object.keys(book.core).length,8);
  assert.equal(book.groups.length,8);
  assert.equal(book.groups.reduce((n,g)=>n+g.parts.length,0),88);
});
test('Only a build flag can opt in a distinct known collection',()=>{
  assert.deepEqual(coverPlan([]),[]);
  assert.deepEqual(coverPlan(['--on-demand=northlight']),['northlight']);
  assert.deepEqual(coverPlan(['--on-demand=northlight,roseglass']),['roseglass','northlight']);
  for(const raw of ['','--on-demand=','--on-demand=all','--on-demand=vale','--on-demand=ROSEGLASS',
      '--on-demand=roseglass,','--on-demand=../roseglass','--on-demand=roseglass,roseglass',
      '--on-demand=https://outside.invalid/a','--on-demand=roseglass&origin=test','--opt=roseglass']){
    assert.throws(()=>coverPlan([raw]));
  }
  assert.throws(()=>coverPlan(['--on-demand=roseglass','--on-demand=northlight']));
});

test('Every plan retains every prior image, detects collisions and requires a local fallback',()=>{
  const prior=JSON.parse(readFileSync(join(import.meta.dirname,'../lanterns/results/build.json'))).builds.tech.files;
  const originals=Object.entries(prior).filter(([p])=>p.endsWith('.webp')).map(([,v])=>v);
  for(const opts of [[],['northlight'],['roseglass'],['roseglass','northlight']]){
    const gallery=readGallery(at,revision,opts);
    const resident=new Set([...originals,...Object.values(gallery.core).map(hash)]);
    checkPlacement(gallery,index,prior,resident,opts);
    const missing=new Set(resident);
    missing.delete(originals[0]);missing.add(hash('wrong'));
    assert.throws(()=>checkPlacement(gallery,index,prior,missing,opts),/Missing original/);
    const duplicate=structuredClone(index);
    Object.values(duplicate)[0].members[0][2]=originals[0];
    assert.throws(()=>checkPlacement(gallery,duplicate,prior,resident,opts),/Duplicate illustration/);
    const noFallback=structuredClone(gallery);
    noFallback.groups[0].theme='missing';
    noFallback.groups[0].optional=false;
    assert.throws(()=>checkPlacement(noFallback,index,prior,resident,opts),/Missing embedded fallback/);
  }
});

for(const site of ['tech','codes']){
  const host='https://cawmmunity.'+site;
  const project=base&&join(base,'..','cawmmunity.'+site);
  const load=async label=>(await import(pathToFileURL(join(project,'dist/server/index.js')).href+'?qa='+label)).default;
  test(site+' serves all prior and current language responses by their original checksums',{skip:!base},async t=>{
    const worker=await load('words');
    let outbound=0;blocked(t,()=>{outbound++;throw Error()});
    const history=JSON.parse(readFileSync(join(import.meta.dirname,'catalogs-1748.json')));
    const perLocale=new Map(Object.keys(history).map(id=>[id,[]]));
    const root=join(project,'public');
    for(const name of readdirSync(root).filter(n=>n.startsWith('words-'))){
      const r=await worker.fetch(new Request(host+'/'+name),{});
      assert.equal(r.status,200);
      assert.match(r.headers.get('Content-Type'),/^application\/json/);
      const bytes=Buffer.from(await r.arrayBuffer());
      assert.deepEqual(bytes,readFileSync(join(root,name)));
      const data=JSON.parse(bytes);
      const [id]=data;
      assert([2,3].includes(data.length)&&perLocale.has(id));
      const version=data.length===2?'base':hash(bytes)===history[id].digest?'previous':'current';
      perLocale.get(id).push(version);
      assert(name.endsWith('-'+hash(bytes).slice(0,16)+'.json'));
    }
    assert.equal(perLocale.size,28);
    for(const [id,list] of perLocale)assert.deepEqual(list.sort(),['base','current','previous'],id);
    assert.equal(outbound,0);
  });
  test(site+' returns all 96 expected WebPs without forwarding the visitor',{skip:!base},async t=>{
    const worker=await load('exact');
    const requests=new Set();
    blocked(t,async(uri,options)=>{
      const g=packs.get(uri);
      assert(g);
      assert.deepEqual(Object.keys(options).sort(),['credentials','method','redirect','referrerPolicy','signal']);
      assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
      assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
      requests.add(uri);
      return new Response(readFileSync(join(at,g.pack)));
    });
    const original=new Set(Object.values(JSON.parse(readFileSync(join(project,'..','build.json'))).builds[site].files));
    for(const [file,expected] of Object.entries(shipping.core)){
      const r=await worker.fetch(new Request(host+'/'+file),{});
      assert.equal(r.status,200);
      assert.equal(r.headers.get('x-caw-art'),null);
      assert.deepEqual(Buffer.from(await r.arrayBuffer()),expected);
    }
    assert.equal(requests.size,0);
    for(const g of shipping.groups){
      const bytes=readFileSync(join(at,g.pack));
      for(const [name,a,n] of g.parts){
        const r=await worker.fetch(new Request(host+name,{headers:{'Cookie':'fiction=example','X-Display':'example'}}),{});
        assert.equal(r.status,200);
        assert.equal(r.headers.get('content-type'),'image/webp');
        assert.equal(r.headers.get('x-caw-art'),'verified');
        assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');
        assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
        const content=Buffer.from(await r.arrayBuffer());
        assert(!original.has(hash(content)));
        assert.deepEqual(content,bytes.subarray(a,a+n));
      }
    }
    assert.equal(requests.size,shipping.groups.length);
  });
  test(site+' rejects off-list paths and gives a no-store local cover when the source is offline',{skip:!base},async t=>{
    const worker=await load('fallback');
    let outbound=0;
    blocked(t,()=>{outbound++;throw Error('offline')});
    const plate=group.parts[0][0];
    const cases=[['https://outside.invalid'+plate,'GET',404],[host+plate+'?anything','GET',404],
      [host+'/.caw-art/'+group.sha,'GET',404],[host+'/plate-roseglass-37.webp','GET',404],
      [host+plate,'POST',405],[host+plate,'HEAD',200],[host+'/tech-vale.webp','GET',200]];
    for(const [where,method,status] of cases){
      const res=await worker.fetch(new Request(where,{method}),{});
      assert.equal(res.status,status);
      if(method==='HEAD')assert.equal(res.body,null);
    }
    assert.equal(outbound,0);
    const fallback={tech:'tech-vale',codes:'codes-vale',boards:'scene-vale10',
      journal:'leaf-vale-9',plate:'scene-vale10',leaf:'leaf-vale-9'};
    for(const group of shipping.groups)for(const [path] of group.parts){
      const role=path.slice(1,path.indexOf('-'));
      const cover=group.optional?fallback[role]:(role==='leaf'?'journal-':'boards-')+group.theme;
      const res=await worker.fetch(new Request(host+path),{});
      assert.equal(res.status,200);assert.equal(res.headers.get('x-caw-art'),'cover');
      assert.equal(res.headers.get('cache-control'),'no-store');
      assert.deepEqual(Buffer.from(await res.arrayBuffer()),readFileSync(join(project,'public',cover+'.webp')));
    }
    assert.equal(outbound,96-Object.keys(shipping.core).length);
  });
}
