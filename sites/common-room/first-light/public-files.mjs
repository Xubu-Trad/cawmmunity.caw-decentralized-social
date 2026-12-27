// Signed-out GETs of the two first-party homepages and the files changed by this release.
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
assert.equal(words.length,28);
const report={origin,at:new Date().toISOString(),revision:build.revision,reading:build.after,pages:[],assets:[],failed:[]};
async function get(name){
  const target=new URL(name,origin);
  assert.equal(target.origin,new URL(origin).origin);
  const r=await fetch(target,{mode:'same-origin',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(25000),headers:{'Cache-Control':'no-cache'}});
  assert.equal(r.status,200,'HTTP '+r.status);
  const value=Buffer.from(await r.arrayBuffer());
  assert(value.length>0&&value.length<700000);
  return {value,media:r.headers.get('content-type')?.split(';')[0]?.trim(),ttl:r.headers.get('strict-transport-security')};
}
const path=n=>join(pair,host,'public',n);
for(const name of ['',zone==='codes'?'tech.html':'codes.html']){
  const file=name||'index.html',local=readFileSync(path(file),'utf8');
  assert.equal(hash(local),files[file]);
  const {value,media,ttl}=await get(name),html=value.toString();
  assert.equal(media,'text/html');
  const tag=s=>s.match(/<meta name="caw-version" content="([^"]+)"/)?.[1];
  assert.equal(tag(html),build.after,'Unexpected reading on '+origin+name);
  const csp=s=>s.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert(csp(local)&&csp(html)===csp(local),'page policy changed');
  const sources=s=>Array.from(s.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/ig),x=>x[1]);
  assert.deepEqual(sources(html).filter(src=>!src.startsWith('/cdn-cgi/')),sources(local));
  const count=s=>Array.from(s.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>/ig)).length;
  report.pages.push({path:name||'/',reading:tag(html),samePageBytes:value.toString()===local,
    inlineAdded:count(html)-count(local),providerPaths:sources(html).filter(src=>src.startsWith('/cdn-cgi/')).length,
    sameScriptSources:true,samePagePolicy:true,hsts:ttl});
}
for(const name of ['i18n.js','first-light.css','room.js','i-journal.js','i-social.js','edition.js',...words]){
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
writeFileSync(record,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(host,build.after,report.pages,report.assets.length,'assets matched',report.failed.length,'failed');
assert.equal(report.failed.length,0,'Some public assets did not match the release');
