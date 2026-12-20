// Anonymous transport check. Only hashes and status flags are retained.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [ref,dest]=process.argv.slice(2);
const baseline=JSON.parse(readFileSync(ref));
const results={observed:new Date().toISOString(),reading:baseline.reading,files:[]};
for(const host of ['cawmmunity.codes','cawmmunity.tech']){
 const reference=baseline.observed[host].files;
 for(const path of ['/', '/reading.js','/reading.css','/room.js','/room.css','/i18n.js','/practice.js','/wallet.js']){
  if(!reference[path])continue;
  const r=await fetch('https://'+host+path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(35000)});
  const data=Buffer.from(await r.arrayBuffer());
  const text=data.toString('utf8');
  const sha256=createHash('sha256').update(data).digest('hex');
  const sitePolicy=(r.headers.get('content-security-policy')||'').split(';').map(x=>x.trim()).filter(Boolean);
  results.files.push({host,path,status:r.status,sha256,equalToEarlierDelivery:sha256===reference[path].sha256,
   release:path==='/'?text.includes(baseline.reading):undefined,
   noStore:r.headers.get('cache-control')?.includes('no-store'),
   denyFraming:sitePolicy.includes("frame-ancestors 'none'")||r.headers.get('x-frame-options')==='DENY',
   noSniff:r.headers.get('x-content-type-options')==='nosniff',
   sentPersonalCredentials:false});
 }
}
writeFileSync(dest,JSON.stringify(results,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(results.reading,results.observed,results.files.length,results.files.filter(x=>x.path!=='/'&&!x.equalToEarlierDelivery).map(x=>x.path));
console.log(results.files.filter(x=>x.path==='/'));
assert(results.files.every(r=>r.status===200&&r.noSniff&&(r.path==='/'?r.release&&r.noStore&&r.denyFraming:r.equalToEarlierDelivery)));
