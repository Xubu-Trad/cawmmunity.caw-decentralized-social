// node asset-check.mjs FINAL_PAIR [REFERENCE_17_PAIR]
// Compare delivered bytes, status and security headers, not just source names.
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const [pair,prior]=process.argv.slice(2);
assert(pair);
const stamp=folder=>JSON.parse(readFileSync(join(folder,'build.json'),'utf8')).after;
const version=stamp(pair);
const old=prior?stamp(prior):'';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={version,sites:{}};
for (const role of ['codes','tech']) {
  const host='cawmmunity.'+role;
  const base=resolve(pair,host);
  const bundle=join(base,'dist/server/index.js');
  const bytes=statSync(bundle).size;
  assert(bytes<32*1024*1024,'32 MiB host file limit');
  const {default:worker}=await import(pathToFileURL(bundle));
  const prev=prior?(await import(pathToFileURL(resolve(prior,host,'dist/server/index.js')))).default:null;
  const assets=readdirSync(join(base,'public')).sort();
  if(prior)assert.deepEqual(assets,readdirSync(join(prior,host,'public')).sort());
  const check=report.sites[role]={bytes,assets:assets.length,correct:0,head:0,redirects:0,refused:0,
    reference:prior?old:null,unchanged:0,stamped:0};
  const request=(engine,path,method='GET',domain=host)=>engine.fetch(new Request('https://'+domain+path,{method}),{});
  const entries=r=>Object.fromEntries(r.headers.entries());
  for (const name of assets) {
    const path='/'+name;
    const expected=readFileSync(join(base,'public',name));
    const domain=path===(role==='tech'?'/codes.html':'/tech.html')?'preview.invalid':host;
    const res=await request(worker,path,'GET',domain);
    assert.equal(res.status,200,name);
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
    if(name.endsWith('.html')) {
      const policy=res.headers.get('content-security-policy');
      assert(policy.includes("frame-ancestors 'none'")&&!/unsafe-eval|unsafe-inline/.test(policy));
    }
    assert.equal(res.headers.get('content-encoding'),null);
    const body=Buffer.from(await res.arrayBuffer());
    assert.equal(sha(body),sha(expected),name);
    check.correct++;
    const head=await request(worker,path,'HEAD',domain);
    assert.equal(head.status,200);assert.equal(head.body,null);
    assert.deepEqual(entries(res),entries(head));check.head++;
    if(prev){
      const before=await request(prev,path,'GET',domain);
      assert.deepEqual(entries(res),entries(before));
      const priorBytes=Buffer.from(await before.arrayBuffer());
      if(sha(body)===sha(priorBytes))check.unchanged++;
      else{
        assert(['index.html',role==='tech'?'codes.html':'tech.html'].includes(name));
        assert(body.toString().includes(version));
        assert.equal(body.toString().replaceAll(version,old),priorBytes.toString());
        check.stamped++;
      }
    }
  }
  for (const [path,method,domain,status] of [
    ['/', 'GET',host,200], ['/','HEAD',host,200], ['/','POST',host,405],
    ['/no-such-asset','GET',host,404],['/?theme=king','GET','www.'+host,308],
    [role==='tech'?'/codes.html':'/tech.html?practice=1','GET',host,308]
  ]){
    const res=await request(worker,path,method,domain);
    assert.equal(res.status,status);
    if(status===308){assert.match(res.headers.get('location'),/^https:\/\/cawmmunity\.(tech|codes)\//);check.redirects++}
    if(status>=400)check.refused++;
    if(method==='GET'&&status===200)assert((await res.text()).includes(version));
  }
}
console.log(JSON.stringify(report,null,2));
