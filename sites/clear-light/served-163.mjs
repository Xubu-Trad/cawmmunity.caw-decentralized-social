import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [source,domain,output]=process.argv.slice(2);
const base=JSON.parse(readFileSync(join(source,'release.json')));
const reg=base.sites.find(d=>d.domain===domain);
assert(reg&&['cawmmunity.codes','cawmmunity.tech'].includes(domain)&&!existsSync(output));
const list=readFileSync(join(source,'preview',reg.inventoryFile),'utf8').trim().split('\n').map(s=>s.split('  '));
assert.equal(base.edition,'Reading 16.3 · In Clear Light');
assert.equal(base.revision,'7bb0e68d9815c4b6fa3bcd72a30b20ee5ce255c9');
const selected=base.changed.filter(path=>path.startsWith(domain+'/')).sort();
assert.equal(selected.length,12);
assert.deepEqual(list.map(r=>r[1]).filter(path=>selected.includes(path)).sort(),selected);
const report={domain,time:new Date().toISOString(),stamp:base.stamp,https:true,matched:[],www:false};
for(const [sha,path] of list){
 if(!selected.includes(path))continue;
 const url='https://'+path.replace('/index.html','/');
 const res=await fetch(url,{redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(30000)});
 if (path.endsWith('.html')&&!path.endsWith('/index.html')){
  const other=domain.endsWith('.codes')?'https://cawmmunity.tech/':'https://cawmmunity.codes/';
  assert.equal(res.status,308); assert.equal(res.headers.get('location'),other);
  report.other={from:url,to:other,status:308};
  await res.body?.cancel(); continue;
 }
 assert.equal(res.status,200,path);
 const data=Buffer.from(await res.arrayBuffer());
 const rawHash=createHash('sha256').update(data).digest('hex');
 let insertion=0;
 if(rawHash!==sha){
  assert(path.endsWith('/index.html'),'non-page resource mismatch');
  const src=readFileSync(join(source,'preview',path),'utf8'),actual=data.toString('utf8');
  const offset=src.lastIndexOf('</body>');
  assert(offset>0&&actual.startsWith(src.slice(0,offset))&&actual.endsWith(src.slice(offset)));
  const extra=actual.slice(offset,actual.length-src.length+offset).trim();
  assert(extra.startsWith('<script>')&&extra.endsWith('</script>')&&extra.includes('/cdn-cgi/challenge-platform/')&&extra.includes('__CF$cv$params'));
  assert.equal(extra.match(/<script/gi).length,1);assert.equal(extra.match(/<\/script/gi).length,1);
  insertion=data.length-Buffer.byteLength(src);
  assert(insertion>0&&insertion<4096);
  assert.equal(createHash('sha256').update(src).digest('hex'),sha);
  assert(res.headers.has('content-security-policy'));
 }
 if(path.endsWith('.html')){
  assert(data.toString().includes(base.stamp));
  assert(res.headers.has('content-security-policy'));
 }
 report.matched.push({url,sourceSHA256:sha,bytes:data.length,byteIdentical:!insertion,addedChallengeBytes:insertion});
}
assert.equal(report.matched.length,11); assert.equal(report.other.status,308);
const redir=await fetch('https://www.'+domain+'/',{redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)});
const target=new URL(redir.headers.get('location')||'/',redir.url);
report.www=[301,302,307,308].includes(redir.status)&&target.href==='https://'+domain+'/';
report.wwwStatus=redir.status;
assert.equal(report.www,true);
await redir.body?.cancel();
writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(report.domain,report.stamp,report.matched.filter(r=>r.byteIdentical).length,'byte-identical, extra challenge bytes',report.matched.map(r=>r.addedChallengeBytes),'www',report.www,redir.status);
