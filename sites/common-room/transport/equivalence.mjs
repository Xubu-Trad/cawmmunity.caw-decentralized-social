// Offline old/new worker regression. Each module must be a reviewed, locally
// built CAW Worker. No external calls or persisted records. Node.js 24.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const [oldCodes,oldTech,newCodes,newTech,seconds,out]=process.argv.slice(2);
assert(/^[1-9]\d*$/.test(seconds));
const expected='max-age='+seconds;
const report={utc:new Date().toISOString(),expected,results:[]};
const hash=data=>createHash('sha256').update(data).digest('hex');
globalThis.fetch=async()=>{throw Error('offline test')};
const sts='strict-transport-security';
for(const [site,before,after] of [['codes',oldCodes,newCodes],['tech',oldTech,newTech]]) {
  const host='cawmmunity.'+site;
  const files=readdirSync(resolve(before,'public')).sort();
  assert.deepEqual(files,readdirSync(resolve(after,'public')).sort());
  const row={site,files:files.length,bytes:0,workers:[],responses:0,apex:0,www:0,unaffected:0};
  const [orig,updated]=await Promise.all([before,after].map(async(dir,i)=>{
    const path=resolve(dir,'dist/server/index.js');
    row.workers[i]=hash(readFileSync(path));
    return (await import(pathToFileURL(path))).default;
  }));
  async function compare(method,origin,path,coverage='apex'){
    const req=new Request(origin+path,{method});
    const a=await orig.fetch(req,{}), b=await updated.fetch(req.clone(),{});
    assert.equal(a.status,b.status);
    const headers=h=>[...h].filter(([k])=>k!==sts);
    assert.deepEqual(headers(a.headers),headers(b.headers));
    assert.equal(b.headers.get(sts),coverage==='unaffected'?null:expected);
    const aa=Buffer.from(await a.arrayBuffer()), bb=Buffer.from(await b.arrayBuffer());
    assert(aa.equals(bb),path);
    if(method==='HEAD')assert.equal(aa.byteLength,0);
    row.responses++;row[coverage]++;
  }
  for(const entry of files){
    assert(/^[a-z0-9_-][a-z0-9._-]*\.[a-z0-9]+$/i.test(entry));
    const a=readFileSync(resolve(before,'public',entry)),b=readFileSync(resolve(after,'public',entry));
    assert(a.equals(b),entry);row.bytes+=a.byteLength;
    for(const method of ['GET','HEAD'])await compare(method,'https://'+host,'/'+entry);
  }
  for(const method of ['GET','HEAD']){
    await compare(method,'https://'+host,'/');
    await compare(method,'https://www.'+host,'/','www');
    for(const origin of ['http://'+host,'http://www.'+host,'https://preview.invalid','http://127.0.0.1:6001']){
      await compare(method,origin,'/','unaffected');
    }
  }
  report.results.push(row);console.log(site,row.files,'files',row.responses,'responses',row.bytes,'unchanged public bytes');
}
writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
