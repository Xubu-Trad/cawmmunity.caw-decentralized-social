// Compose a reproducible, offline Worker with the correct website files.
// The read-only site has no database. The Journal keeps the existing binding,
// API and migrations. No hosting control plane, credentials or publishing.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync,lstatSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const files={
  'build-worker.mjs':'38f60ad1fbc2b4809f9a81d19362b276747ec9674ab3759c0ed061048a9600d2',
  'flock-api.mjs':'3fc91ccc4e100846d8cf290a1a8289059a8ef62cf0bb1db33e144fdbbfb11c94',
  'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
  'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
};
export const sha=b=>createHash('sha256').update(b).digest('hex');
const checked=f=>{
  assert.ok(lstatSync(f).isFile(),f);
  return readFileSync(f);
};
// The only service in the reading build is the existing hosted discussion.
// This exact predicate is copied into the worker, not interpreted by a client.
// The pinned Journal module still enforces its own origin and identity rules.
export function journalRoute(method,path){
  return path==='/api/flock' ? method==='GET'||method==='POST' :
    method==='GET' && /^[/]api[/](?:portrait[/][1-9][0-9]*|photo[/][1-9][0-9]*[/][0-3])$/.test(path);
}
function patch(code){
  const once=(find,put)=>{
    assert.equal(code.split(find).length,2,'Reconcile '+find.slice(0,26));
    code=code.replace(find,()=>put);
  };
  // The HTML policy also covers file previews. Mirror it at response level
  // so frame-ancestors is honored. Keep the guide's opt-in RPC allowlist.
  once('const worker = `',`const policy = Object.fromEntries(entries.filter(([n])=>n.endsWith('.html')).map(([n,[type,b64]])=>{
  const text=Buffer.from(b64,'base64').toString('utf8');
  const match=/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i.exec(text);
  if(!match || !match[1].includes("default-src 'none'") || /unsafe-inline|unsafe-eval/.test(match[1]))
    throw Error('Unexpected document policy '+n);
  return [n,match[1]+"; frame-ancestors 'none'; object-src 'none'"];
}));
const worker = \``);
  once('const files = new Map(', 'const policy = ${JSON.stringify(policy)};\\nconst files = new Map(');
  once("if (url.pathname.startsWith('/api/')) return flockAPI(request, env.DB);",
    "if (url.pathname.startsWith('/api/')) { if(url.origin!=='https://'+apex)return new Response(null,{status:403,headers:{'Cache-Control':'no-store'}});if(!journalRoute(request.method,url.pathname))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});return flockAPI(request,env.DB); }");
  once('const files = new Map(',journalRoute.toString()+'\nconst files = new Map(');
  // Revalidate the inert reader instead of retaining an old document or script.
  once(" : 'no-cache',"," : 'no-store',");
  once('    const path = url.pathname',`    const alternate=apex.endsWith('.codes')?'/tech':'/codes';
    if(url.host===apex && [alternate,alternate+'.html'].includes(url.pathname)){
      const other=apex.endsWith('.codes')?'cawmmunity.tech':'cawmmunity.codes';
      return new Response(null,{status:308,headers:{Location:'https://'+other+'/'+url.search,'Cache-Control':'no-store'}});
    }
    const path = url.pathname`);
  once("      'Referrer-Policy': 'no-referrer',",`      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',`);
  once("    if (request.method === 'HEAD')",`    const doc=files.has(path)?path:path+'.html';
    if(type.startsWith('text/html'))headers['Content-Security-Policy']=policy[doc];
    if (request.method === 'HEAD')`);
  return code;
}
export function input(preview,domain){
  assert.ok(['cawmmunity.tech','cawmmunity.codes'].includes(domain));
  const map=new Map();
  const index=checked(join(preview,'SHA256SUMS'));
  for(const ln of index.toString('utf8').trimEnd().split('\n')){
    const m=/^([\da-f]{64})  (cawmmunity\.(?:tech|codes))\/([a-z0-9][a-z0-9.-]+)$/.exec(ln);
    assert.ok(m,ln);
    if(m[2]!==domain)continue;
    const bytes=checked(join(preview,domain,m[3]));
    assert.equal(sha(bytes),m[1],m[3]);
    assert.ok(!map.has(m[3]));map.set(m[3],bytes);
  }
  assert.deepEqual(readdirSync(join(preview,domain)).sort(),[...map.keys()].sort());
  assert.ok(map.get('index.html').includes('href="https://'+domain+'/"'));
  assert.ok(map.get('ledger.html').includes('ledger.js'));
  assert.equal(map.size,100);
  return {map,inventory:sha(index)};
}

export function build(preview,domain,out,sources=fileURLToPath(new URL('../',import.meta.url))){
  const {map,inventory}=input(preview,domain);
  const tech=domain==='cawmmunity.tech';
  mkdirSync(out);
  for(const dir of ['public','.openai',...(tech?['drizzle']:[])])mkdirSync(join(out,dir));
  const put=(n,b)=>writeFileSync(join(out,n),b,{flag:'wx'});
  put('.openai/hosting.json',JSON.stringify({version:1,...(tech?{d1:'DB'}:{})})+'\n');
  for(const [name,hash] of Object.entries(files)){
    if(!tech&&name!=='build-worker.mjs')continue;
    const b=checked(join(sources,name));
    assert.equal(sha(b),hash,name);
    put(name,name==='build-worker.mjs'?patch(b.toString('utf8')):b);
  }
  for(const [n,b] of map)put('public/'+n,b);
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:out,stdio:'pipe'});
  const bytes=checked(join(out,'dist/server/index.js'));
  assert.equal(bytes.includes('x-test-visitor'),false);
  assert.equal(bytes.includes('oai-authenticated-user-id'),tech);
  return {domain,inventory,assets:map.size,worker:sha(bytes),builder:sha(checked(join(out,'build-worker.mjs'))),
    database:tech?'DB':null,upgradedSchema:false,fixture:false,publicTransactions:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [preview,domain,out]=process.argv.slice(2);
  console.log(JSON.stringify(build(preview,domain,out)));
}
