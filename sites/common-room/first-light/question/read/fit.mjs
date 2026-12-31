// Verify one optional, static share page on temporary copies of the two builds.
// Only public files and the pinned build scripts are read. No hosted checkout,
// Site access, credentials, real database, deployment or network are needed.
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,realpathSync,readdirSync,lstatSync,statfsSync,
  mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {join,dirname,resolve,basename} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {build} from './render.mjs';

const [pair,report]=process.argv.slice(2);
assert(pair&&report&&report.endsWith('.json')&&process.argv.length===4,
  'node fit.mjs path/to/17-4-18 path/to/new-report.json');
const root=realpathSync(pair),base=realpathSync(dirname(resolve(report)));
assert(!base.startsWith(root),'use an unrelated results directory');
const revision='184f5ac48a041ba8b53359d74ebba5b74f4b6c2c';
const sha=data=>createHash('sha256').update(data).digest('hex');
const expected={
  codes:{builder:'a4c1e6727f4d8419f6f391ce7ac7698ce4e5fcba55c8b6acceb59c82e76b54bf',
    worker:'d223bf62f67cc7b4f7b5c06dc470c8c789ef182ae37a39f42b5ca95bdc952537',journal:null},
  tech:{builder:'ffa4a5f2416625e651b3444250f664b7a272b4ee36ed8b44f4d0241711dd34e7',
    worker:'d6f3ef8eff0a9d53d646dd1444a15791984c2172e542ee78c1f27ed315738a63',
    journal:'74046f50342e906e87391c3a727a674aac18179dbe1968b0d671fdb37e2ac327'}
};
function read(dir,name,hash){
  const path=join(dir,name);
  assert(lstatSync(path).isFile()&&realpathSync(path)===path);
  const bytes=readFileSync(path);
  if(hash)assert.equal(sha(bytes),hash,name);
  return bytes;
}
function put(dir,name,data){writeFileSync(join(dir,name),data,{flag:'wx'})}
const pairData=JSON.parse(read(root,'build.json'));
assert.equal(pairData.revision,revision);
const page=build(),limit=32*1024*1024;
const handout=sha(page);
assert.equal(handout,'28925623f3bee27fb5c218d5da385ef687a7c2109f5e24945a16f64bbb418449');
const result={revision,handout,limit,localOnly:true,addedFile:'like.html',locations:{}};
const policy=page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
async function serve(dir,domain){
  // Load the worker in its own process to keep memory bounded across the pair.
  const src=`
    import assert from 'node:assert/strict';
    import {createHash} from 'node:crypto';
    globalThis.fetch=()=>{throw Error('no outside calls')};
    const {default:app}=await import('./dist/server/index.js');
    const hash=b=>createHash('sha256').update(b).digest('hex');
    const domain=${JSON.stringify(domain)}, home='https://'+domain;
    const env=new Proxy({},{get(){throw Error('unexpected binding access')}});
    const read=(segment,method='GET')=>app.fetch(new Request(home+segment,{method}),env);
    for(const path of ['/like','/like.html']){
      const r=await read(path);
      assert.equal(r.status,200);
      assert.equal(hash(await r.text()),${JSON.stringify(handout)});
      const headers={
        'Cache-Control':'no-store','Content-Security-Policy':${JSON.stringify(policy+"; frame-ancestors 'none'; object-src 'none'")},
        'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer',
        'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff',
        'X-Frame-Options':'DENY','Set-Cookie':null,'Strict-Transport-Security':'max-age=86400'
      };
      for(const [key,value] of Object.entries(headers))assert.equal(r.headers.get(key),value,key);
      const head=await read(path,'HEAD');
      assert.equal(head.status,200);assert.equal(head.body,null);
      assert.equal(head.headers.get('Content-Security-Policy'),headers['Content-Security-Policy']);
      assert.equal((await read(path,'POST')).status,405);
    }
    const www=await app.fetch(new Request('https://www.'+domain+'/like'),env);
    assert.equal(www.status,308);assert.equal(www.headers.get('Location'),home+'/like');
    assert.equal((await read('/like/fake')).status,404);
    const previous=await read('/');
    assert.equal(previous.status,200);
    assert.equal(hash(await previous.text()),${JSON.stringify(pairData.builds[domain.split('.').at(-1)].files['index.html'])});
    console.log('OK');
  `;
  const r=spawnSync(process.execPath,['--input-type=module','-'],{cwd:dir,encoding:'utf8',input:src,windowsHide:true,timeout:90000});
  assert.equal(r.status,0,r.stderr?.slice(-600));assert.equal(r.stdout.trim(),'OK');
}
async function measure(zone){
  const domain='cawmmunity.'+zone,from=join(root,domain),manifest=pairData.builds[zone];
  const pin=expected[zone],names=Object.keys(manifest.files).sort();
  assert.deepEqual(names,readdirSync(join(from,'public')).sort());
  assert.equal(names.filter(x=>x.endsWith('.webp')).length,837);
  assert(!names.includes('like.html'));
  const fs=statfsSync(base);assert(fs.bavail*fs.bsize>135*1024*1024,'need temporary build space');
  const tmp=mkdtempDisposableSync(join(base,'leaf-check-'));
  const dir=realpathSync(tmp.path);
  assert.equal(dirname(dir),base);assert(/^leaf-check-[A-Za-z0-9]+$/.test(basename(dir)));
  assert(dir!==root&&!lstatSync(dir).isSymbolicLink());
  try{
    for(const folder of ['public','.openai','drizzle'])mkdirSync(join(dir,folder));
    put(dir,'package.json','{"private":true,"type":"module"}');
    put(dir,'.openai/hosting.json',zone==='tech'?'{"d1":"DB"}':'{}');
    for(const file of names){
      assert(/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/.test(file)&&!file.includes('..'));
      put(dir,'public/'+file,read(from,'public/'+file,manifest.files[file]));
    }
    put(dir,'build-worker.mjs',read(from,'build-worker.mjs',pin.builder));
    if(pin.journal)put(dir,'flock-api.mjs',read(from,'flock-api.mjs',pin.journal));
    function compile(){
      const made=spawnSync(process.execPath,['build-worker.mjs',domain],{cwd:dir,windowsHide:true,encoding:'utf8',timeout:90000});
      assert.equal(made.status,0,made.stderr?.slice(-280));
      const b=read(dir,'dist/server/index.js');
      return {bytes:b.length,sha256:sha(b)};
    }
    const before=compile();
    assert.equal(before.sha256,pin.worker);
    assert.equal(before.bytes,manifest.size);
    put(dir,'public/like.html',page);
    const after=compile();
    assert(after.bytes>before.bytes&&after.bytes<limit);
    await serve(dir,domain);
    assert.equal(sha(read(from,'dist/server/index.js')),pin.worker);
    result.locations[domain]={before,after,added:after.bytes-before.bytes,remaining:limit-after.bytes,
      originalFiles:names.length,unchangedWebP:837,unchangedHome:true,servedBothPaths:true,
      rejectedPost:true,bindingsRead:false,externalRequests:0};
    console.log(zone,after.bytes,'bytes',limit-after.bytes,'free');
  }finally{
    assert.equal(realpathSync(tmp.path),dir);assert.equal(dirname(dir),base);
    tmp.remove();
  }
}
for(const zone of ['codes','tech'])await measure(zone);
writeFileSync(report,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
