// Signed-out GETs of the canonical homepage, its peer redirect and the files changed by this release.
// Never open sign-in, send cookies or follow a redirect. No profile or post data.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {hash} from './notice.mjs';

const [zone,pair,record]=process.argv.slice(2);
assert(['codes','tech'].includes(zone)&&pair&&record,'node public-files.mjs codes|tech PAIR NEW_REPORT');
const build=JSON.parse(readFileSync(join(pair,'build.json')));
assert(/^[0-9a-f]{40}$/.test(build.revision));
const host='cawmmunity.'+zone;
const origin='https://'+host+'/';
const files=build.builds[zone].files;
const words=Object.keys(files).filter(n=>/^words-[a-zA-Z-]+-[a-f0-9]{16}\.json$/.test(n)).sort();
assert.equal(words.length,56);
const report={origin,at:new Date().toISOString(),revision:build.revision,reading:build.after,pages:[],assets:[],failed:[]};
async function get(name,alias=false){
  const target=new URL(name,origin);
  assert.equal(target.origin,new URL(origin).origin);
  const r=await fetch(target,{mode:'same-origin',redirect:alias?'manual':'error',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(25000),headers:{'Cache-Control':'no-cache'}});
  if(alias){
    // The production router sends the legacy peer path to its own canonical host.
    // Require that exact destination and permanent status, without following it.
    const peer='https://cawmmunity.'+(zone==='codes'?'tech':'codes')+'/';
    assert.equal(r.status,308,'expected canonical redirect');
    assert.equal(r.headers.get('location'),peer);
    await r.body?.cancel();
    return {path:'/'+name,status:r.status,to:peer,hsts:r.headers.get('strict-transport-security')};
  }
  assert.equal(r.status,200,'HTTP '+r.status);
  if(name==='local-reader.js'){
    assert.equal(r.headers.get('content-security-policy'),"default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');
  }
  const value=Buffer.from(await r.arrayBuffer());
  assert(value.length>0&&value.length<700000);
  return {value,media:r.headers.get('content-type')?.split(';')[0]?.trim(),ttl:r.headers.get('strict-transport-security'),
    art:r.headers.get('x-caw-art'),policy:r.headers.get('cross-origin-resource-policy')};
}
const path=n=>join(pair,host,'public',n);
report.redirect=await get(zone==='codes'?'tech.html':'codes.html',true);
{
  const name='',file='index.html',local=readFileSync(path(file),'utf8');
  assert.equal(hash(local),files[file]);
  const {value,media,ttl}=await get(name),html=value.toString();
  assert.equal(media,'text/html');
  const tag=s=>s.match(/<meta name="caw-version" content="([^"]+)"/)?.[1];
  assert.equal(tag(html),build.after,'Unexpected reading on '+origin+name);
  const csp=s=>s.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert(csp(local)&&csp(html)===csp(local),'page policy changed');
  const sources=s=>Array.from(s.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/ig),x=>x[1]);
  assert.deepEqual(sources(html),sources(local),'external scripts changed');
  // Record the transit difference without storing challenge state. These
  // strings classify an observation only. They cannot authenticate its author.
  const inline=s=>Array.from(s.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/ig),m=>m[1]);
  assert.equal(inline(local).length,0,'build should contain no inline scripts');
  const extra=inline(html),markers=['__CF$cv$params','/cdn-cgi/challenge-platform/','/scripts/jsd/main.js'];
  const challenge=extra.filter(s=>markers.every(m=>s.includes(m))).length;
  assert(extra.length<=1&&challenge===extra.length,'unexpected inline script. Check delivery before reporting a match');
  report.pages.push({path:'/',reading:tag(html),samePageBytes:html===local,
    inlineAdded:extra.length,challengeMarkers:challenge,providerPaths:sources(html).filter(src=>src.startsWith('/cdn-cgi/')).length,
    sameScriptSources:true,samePagePolicy:true,hsts:ttl});
}
for(const name of ['i18n.js','first-light.css','room.js','i-journal.js','i-veil.js','i-social.js','edition.js','reading.js','i-tools.js','i-scenes.js','i-motion.js','reading.css','room.css','journal.css',...(zone==='tech'?['local-reader.js']:[]),...words]){
  try{
    const {value,media}=await get(name);
    assert.equal(hash(value),files[name],'file digest');
    const kind=name.endsWith('.json')?'json':name.endsWith('.css')?'css':'js';
    assert(({json:['application/json'],css:['text/css'],js:['application/javascript','text/javascript']})[kind].includes(media),'wrong type');
    report.assets.push({name,media,bytes:value.length,sha256:files[name]});
  }catch(e){
    report.failed.push({name,reason:String(e.message).split('\n')[0].slice(0,66)});
  }
}
const plates=JSON.parse(readFileSync(new URL('./gallery/gallery.json',import.meta.url)));
const rows=Object.values(plates).flatMap(row=>row.members);
assert.equal(rows.length,96);
report.art=[];
for(const [name,size,sha256] of rows){
  assert(/^[a-z0-9-]+\.webp$/.test(name));
  try{
    const {value,media,art,policy}=await get(name);
    assert.equal(media,'image/webp');
    assert.equal(policy,'same-origin');
    const resident=Object.hasOwn(files,name);
    if(!resident)assert.equal(art,'verified','expected a verified plate');
    assert.equal(value.length,size,'size');
    assert.equal(hash(value),sha256,'image digest');
    report.art.push({name,bytes:value.length,sha256,delivery:resident?'resident':art});
  }catch(e){
    report.failed.push({name,reason:String(e.message).split('\n')[0].slice(0,66)});
    if(report.failed.length>12)break;
  }
}
console.log(host,report.art.length,'art hashes matched');
writeFileSync(record,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(host,build.after,report.pages,report.assets.length,'assets matched',report.failed.length,'failed');
assert.equal(report.failed.length,0,'Some public assets did not match the release');
