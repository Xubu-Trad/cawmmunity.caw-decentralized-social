// A pinned catalogue of passive WebP data. Art never consults the Journal,
// the viewer's language, the wallet, cookies, or a user-supplied origin.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {themes} from './scenes8.mjs';

const hex=bytes=>createHash('sha256').update(bytes).digest('hex');
const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function source(folder,name){
  assert(/^[a-z][a-z0-9-]*\.(webp|bin|json)$/.test(name));
  const file=join(folder,name);
  assert(lstatSync(file).isFile());
  return readFileSync(file);
}

export function readGallery(folder,revision,remoteThemes=[]){
  assert(/^[a-f0-9]{40}$/.test(revision));
  assert(Array.isArray(remoteThemes)&&remoteThemes.every(t=>themes.includes(t)),'Unknown optional collection');
  assert(lstatSync(folder).isDirectory());
  const index=JSON.parse(source(folder,'gallery.json'));
  const core=Object.create(null),groups=[],seen=new Set(),all=new Set();
  for(const theme of themes){
    const optional=remoteThemes.includes(theme);
    const expected=new Set(['tech','codes','journal','boards'].map(k=>k+'-'+theme+'.webp'));
    for(let i=1;i<=36;i++)expected.add('plate-'+theme+'-'+String(i).padStart(2,'0')+'.webp');
    for(let i=1;i<=8;i++)expected.add('leaf-'+theme+'-'+i+'.webp');
    for(const id of ['tech-'+theme,'main-'+theme,...[1,2,3,4].map(n=>'sheet-'+theme+'-'+n)]){
      const {pack,size,sha,members}=index[id];
      const sheet=id.startsWith('sheet-');
      assert.equal(pack,sheet?id+'.bin':null);
      assert(valid(sha)&&Number.isSafeInteger(size)&&size>0&&size<2*1024*1024);
      const bytes=sheet?source(folder,pack):Buffer.concat(members.map(([file])=>source(folder,file)));
      assert.equal(bytes.length,size);
      assert.equal(hex(bytes),sha);
      const parts=[];
      let start=0;
      for(const [file,n,digest,w,h] of members){
        assert(expected.delete(file)&&!all.has(file),file);
        assert.equal(sheet,/^(?:plate|leaf)-/.test(file));
        assert(Number.isSafeInteger(n)&&n>32&&start+n<=size);
        const img=bytes.subarray(start,start+n);
        assert.equal(hex(img),digest);assert(!seen.has(digest),'Duplicate artwork '+file);
        assert.equal(img.toString('ascii',0,4),'RIFF');assert.equal(img.readUInt32LE(4)+8,n);
        assert.equal(img.toString('ascii',8,16),'WEBPVP8 '); // stills only
        assert.equal(img.readUInt16LE(26)&16383,w);assert.equal(img.readUInt16LE(28)&16383,h);
        assert(w>=500&&w<=3200&&h>=144&&h<=1600);
        seen.add(digest);all.add(file);
        if(sheet)parts.push(['/'+file,start,n]);
        else if(!optional)core[file]=img;
        else groups.push({pack:file,size:n,sha:digest,parts:[['/'+file,0,n]],theme,optional:true});
        start+=n;
      }
      assert.equal(start,size);
      if(sheet)groups.push({pack,size,sha,parts,theme,optional});
    }
    assert.equal(expected.size,0);
  }
  assert.equal(Object.keys(index).length,themes.length*6);
  return {core,groups,revision};
}

// Isolated runtime. The small in-memory cache contains only fully verified
// public art bytes. Never share a fetch, stream, cookie or visitor identifier.
export function artShelf(groups,revision){
  const names=new Map();
  const remembered=new Map();
  const root='https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/'+
    revision+'/sites/common-room/first-light/gallery/';
  for(const group of groups){
    for(const [path,offset,count] of group.parts){
      const role=path.slice(1,path.indexOf('-'));
      const safe={tech:'tech-vale',codes:'codes-vale',boards:'scene-vale10',
        journal:'leaf-vale-9',plate:'scene-vale10',leaf:'leaf-vale-9'};
      const fallback=group.optional?'/'+safe[role]+'.webp':
        '/'+(role==='leaf'?'journal':'boards')+'-'+group.theme+'.webp';
      names.set(path,{group,offset,count,fallback});
    }
  }
  async function verified(res,group){
    if(!res?.body)return null;
    if(res.status!==200||res.redirected){await res.body.cancel();return null}
    const advertised=res.headers.get('Content-Length');
    if(advertised!==null&&Number(advertised)!==group.size){
      await res.body.cancel();return null;
    }
    const reader=res.body.getReader(),copy=new Uint8Array(group.size);
    let offset=0;
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        if(!value||offset+value.length>copy.length){
          await reader.cancel();return null;
        }
        copy.set(value,offset);offset+=value.length;
      }
    }finally{reader.releaseLock()}
    if(offset!==copy.length)return null;
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',copy));
    const digest=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
    return digest===group.sha?copy:null;
  }
  async function load(group,apex){
    if(remembered.has(group.sha))return remembered.get(group.sha);
    const url=root+group.pack;
    const cache=globalThis.caches?.default;
    const key='https://'+apex+'/.caw-art/'+group.sha;
    let bytes=null;
    if(cache){
      try{bytes=await verified(await cache.match(key),group)}catch{}
    }
    if(!bytes){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),6500);
      try{
        // Fixed HTTPS destination per group. Never forward the incoming Request.
        const response=await fetch(url,{method:'GET',redirect:'error',credentials:'omit',
          referrerPolicy:'no-referrer',signal:controller.signal});
        bytes=await verified(response,group);
      }finally{clearTimeout(timer)}
      if(bytes&&cache)try{
        await cache.put(key,new Response(bytes,{headers:{
          'Content-Type':'application/octet-stream','Cache-Control':'public, max-age=86400'
        }}));
      }catch{/* Local caching is an optimization only. */}
    }
    if(bytes){
      if(remembered.size>=4)remembered.delete(remembered.keys().next().value);
      remembered.set(group.sha,bytes);
    }
    return bytes;
  }
  async function read(item,apex){
    try{
      const bytes=await load(item.group,apex);
      if(bytes)return bytes.slice(item.offset,item.offset+item.count);
    }catch{/* Outages only affect the illustration. */}
    return null;
  }
  return {names,read};
}

export function includeGallery(source,gallery){
  let s=source.toString();
  const patch=(before,after)=>{
    assert.equal(s.split(before).length,2,'Unexpected packaging step '+before);
    s=s.replace(before,()=>after);
  };
  const at='const files = new Map(';
  const make='const publishedArt=('+artShelf.toString()+')('+
    JSON.stringify(gallery.groups)+','+JSON.stringify(gallery.revision)+');';
  patch(at,make+'\n'+at);
  const lookup="    const entry = files.get(path) ?? files.get(path + '.html');";
  patch(lookup,[
    "    const frame = url.origin==='https://'+apex && !url.search ? publishedArt.names.get(path) : undefined;",
    "    const entry = frame ? files.get(frame.fallback) : files.get(path) ?? files.get(path + '.html');"
  ].join('\n'));
  const head="    if (request.method === 'HEAD') return new Response(null, { headers });";
  patch(head,[head,
    '    if(frame){',
    '      const art=await publishedArt.read(frame,apex);',
    "      headers['X-CAW-Art']=art?'verified':'cover';",
    '      if(art)return new Response(art,{headers});',
    "      headers['Cache-Control']='no-store';",
    '    }'
  ].join('\n'));
  return Buffer.from(s);
}
