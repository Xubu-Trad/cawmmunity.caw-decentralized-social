// Entirely isolated. No production DNS, HTTP fetch, hosting access, login
// or D1 export. Requests go to the generated Worker function in this process.
import {DatabaseSync,backup} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {readFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {locked} from './availability.mjs';
import {build,sha,input} from './host.mjs';
import {flockAPI} from '../flock-api.mjs';
const [preview,...extra]=process.argv.slice(2);
assert.ok(preview&&!extra.length);
const tmp=mkdtempSync(join(tmpdir(),'caw-stage-'));
const base='https://cawmmunity.tech';
const results=[];
async function check(domain){
  const dir=join(tmp,domain);
  const summary=build(preview,domain,dir);
  results.push(summary);
  const source=readFileSync(join(dir,'dist/server/index.js'));
  const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
  const origin='https://'+domain;
  const send=(path,method='GET')=>worker.fetch(new Request(origin+path,{method}),{});
  const {map}=input(preview,domain);
  const alt=domain.endsWith('tech')?'codes':'tech';
  for(const [name,bytes] of map){
    // Mirrors retain the cross-site page. The apex issues a 308 instead.
    const asset=method=>name===alt+'.html'
      ?worker.fetch(new Request('https://mirror.invalid/'+name,{method}),{})
      :send('/'+name,method);
    const res=await asset('GET');
    assert.equal(res.status,200);
    assert.equal(res.headers.get('x-content-type-options'),'nosniff');
    assert.equal(res.headers.get('referrer-policy'),'no-referrer');
    assert.ok(res.headers.get('permissions-policy').includes('payment=()'));
    assert.equal(res.headers.get('x-frame-options'),'DENY');
    assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin');
    if(/\.(?:html|js|css)$/.test(name))assert.equal(res.headers.get('cache-control'),'no-store');
    assert.equal(res.headers.has('set-cookie'),false);
    assert.equal(res.headers.has('access-control-allow-origin'),false);
    if(name.endsWith('.html')){
      const policy=res.headers.get('content-security-policy');
      for(const rule of ["default-src 'none'","frame-ancestors 'none'","form-action 'none'","base-uri 'none'"])
        assert.ok(policy.includes(rule));
      if(name==='ledger.html'||name==='decisions.html')assert.ok(policy.includes("connect-src 'none'"));
      assert.ok(!/unsafe-eval|unsafe-inline/.test(policy));
    }
    assert.equal(sha(Buffer.from(await res.arrayBuffer())),sha(bytes),name);
    assert.equal((await asset('HEAD')).status,200);
    assert.ok(!/^(sw\.|service.worker|fixture|mock|test-|\.env)/i.test(name));
  }
  assert.equal((await send('/'+alt)).status,308);
  const away=await send('/'+alt+'.html?theme=dream');
  assert.equal(away.status,308);
  assert.equal(away.headers.get('location'),'https://cawmmunity.'+alt+'/?theme=dream');
  const www=await worker.fetch(new Request('https://www.'+domain+'/ledger.html?q=1'),{});
  assert.equal(www.status,308);
  assert.equal(www.headers.get('location'),origin+'/ledger.html?q=1');
  assert.equal(sha(Buffer.from(await (await send('/')).arrayBuffer())),sha(map.get('index.html')));
  assert.equal((await send('/nonexistent')).status,404);
  assert.equal((await send('/','POST')).status,405);
  assert.equal((await send('/api/flock')).status,domain.endsWith('codes')?404:503);
  // No path for payments even when a deep link requests the funded UI.
  // A read of any binding here would fail this test.
  const inert=Object.defineProperty({},'DB',{get(){throw Error('Unexpected DB access')}});
  for(const op of [...Object.values(locked).flat(),'rpc','relay','submit','transaction']){
    for(const path of ['/api/'+op,'/'+op])for(const method of ['GET','POST']){
      const req=new Request(origin+path+'?enabled=true&chain=11155111',{method});
      const answer=await worker.fetch(req,inert);
      assert.ok([404,405].includes(answer.status),domain+' '+method+' '+path+' '+answer.status);
    }
  }
  const old=await send('/?wallet=on&tx=enabled&network=sepolia');
  assert.equal(sha(Buffer.from(await old.arrayBuffer())),sha(map.get('index.html')));
  return worker;
}
const connect=db=>({
  batch(items){
    db.exec('BEGIN');
    try{const rs=items.map(x=>x.run());db.exec('COMMIT');return rs;}
    catch(e){db.exec('ROLLBACK');throw e;}
  },
  prepare(sql){
    const q=db.prepare(sql);
    return {bind:(...a)=>({
      first:()=>q.get(...a)??null,all:()=>({results:q.all(...a)}),run:()=>({meta:q.run(...a)})
    })};
  }
});
const tables=['flock','hunters','marks','notes'];
function snapshot(db){
  assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map(r=>r.integrity_check),['ok']);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const all={schema:db.prepare("SELECT name,sql FROM sqlite_schema ORDER BY type,name").all()};
  for(const name of tables)all[name]=db.prepare('SELECT * FROM '+name+(name==='flock'?' ORDER BY 1,2':' ORDER BY 1,2,3')).all();
  return Object.fromEntries(Object.entries(all).map(([n,rows])=>[n,[rows.length,sha(JSON.stringify(rows))]]));
}
const old={fetch:(request,{DB})=>flockAPI(request,DB)};
function portal(worker,db,user){
  return async (data=null,status=200,path='/api/flock',url=base,origin=base)=>{
    const headers=new Headers();
    // A synthetic gateway sets identity from a named fixture. The web
    // request has no parameter that maps to an authenticated user ID.
    if(user)headers.set('oai-authenticated-user-id','offline-principal-'+user);
    if(data){headers.set('origin',origin);headers.set('content-type','application/json');}
    const res=await worker.fetch(new Request(url+path,{method:data?'POST':'GET',headers,
      body:data?JSON.stringify(data):undefined}),{DB:connect(db)});
    assert.equal(res.status,status,JSON.stringify({action:data?.action,status,path}));
    assert.match(res.headers.get('cache-control')||'',/no-store/);
    if(res.headers.get('content-type')==='image/jpeg')return Buffer.from(await res.arrayBuffer());
    return res.headers.get('content-type')?.startsWith('application/json')?res.json():null;
  };
}
const profile=name=>({action:'profile',name,portrait:null,about:'یک نمونه · 読む · café'});
const message=(body,parent=null)=>({action:'publish',body,parent,board:'general',ticket:randomUUID()});
// Reuse the pinned two-pixel JPEG in the original Journal integration test.
const picture=readFileSync(new URL('../test-flock.mjs',import.meta.url),'utf8')
    .match(/\/9j\/[A-Za-z0-9+/]{100,}={0,2}/)?.[0];
assert.ok(picture);
async function restore(){
  await check('cawmmunity.codes');
  const next=await check('cawmmunity.tech');
  const first=new DatabaseSync(join(tmp,'original.db'));
  const migrations=new URL('../drizzle/',import.meta.url);
  for(const sql of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort())
    first.exec(readFileSync(new URL(sql,migrations),'utf8'));
  const a=portal(old,first,'a'),b=portal(old,first,'b');
  await a({...profile('amber'),portrait:picture});
  await b(profile('indigo'));
  const amber=(await a()).me.id,indigo=(await b()).me.id;
  const article={...message('برای همه · こんにちは · Buenos días'),photos:[{alt:'庭',data:picture}]};
  await a(article);await a(article);
  const post=(await a()).posts[0].id;
  await b(message('respuesta',post));
  await b({action:'follow',id:amber,on:true});
  for(const action of ['like','recaw'])await b({action,id:post,on:true});
  const before=snapshot(first);
  const data={action:'export',id:amber,after:0};
  const same={action:'export',id:indigo,after:0};
  const exportA=await a(data),exportB=await b(same);
  const photo='/api/photo/'+post+'/0';
  const pixels=await a(null,200,photo);
  assert.equal(exportA.note.body,article.body);
  assert.equal(exportA.note.photos[0],pixels.toString('base64'));
  assert.deepEqual(exportB.following,['amber']);assert.equal(exportB.reactions.length,2);
  assert.equal(before.notes[0],2);
  const copy=join(tmp,'snapshot.db');
  await backup(first,copy);
  first.close();
  const saved=sha(readFileSync(copy));
  const stage=new DatabaseSync(copy,{readOnly:true});
  const dest=join(tmp,'restored.db');
  await backup(stage,dest);
  stage.close();
  const db=new DatabaseSync(dest);
  assert.deepEqual(snapshot(db),before);
  const author=portal(next,db,'a'),reader=portal(next,db,'b'),guest=portal(next,db);
  assert.deepEqual(await author(data),exportA);
  assert.deepEqual(await reader(same),exportB);
  assert.deepEqual(await guest(null,200,photo),pixels);
  assert.equal((await guest()).me,null);
  assert.equal((await reader()).me.name,'indigo');
  await guest(profile('test'),401);
  await reader(data,409);
  await reader(profile('amber'),400);
  await reader({action:'remove',id:post},404);
  await reader({action:'erase',id:amber,confirm:'amber'},409);
  await reader(null,403,'/api/flock','https://unrelated.invalid');
  await author(article,403,'/api/flock',base,'https://cawmmunity.codes');
  assert.deepEqual(snapshot(db),before);
  const afterRelease=message('post after release');
  await author(afterRelease);
  const latest=(await guest()).posts[0].id;
  assert.equal((await guest()).posts[0].body,afterRelease.body);
  const after=snapshot(db);
  db.close();
  // Roll back the code, not the database. Preserve all post-upgrade writes.
  const reopened=new DatabaseSync(dest);
  assert.deepEqual(snapshot(reopened),after);
  const former=portal(old,reopened,'a');
  assert.equal((await former()).posts[0].body,afterRelease.body);
  assert.deepEqual(await former({...data,after:post}).then(r=>r.note.id),latest);
  assert.equal((await portal(old,reopened)()).signedIn,false);
  await former({action:'erase',id:amber,confirm:'amber'});
  const fresh=portal(next,reopened,'a');
  assert.equal((await fresh()).me,null);
  await fresh(null,404,photo);
  assert.equal((await portal(next,reopened,'b')(same)).note.body,'respuesta');
  const counts=snapshot(reopened);
  assert.equal(counts.marks[0],0);assert.equal(counts.flock[0],0);
  await fresh(profile('amber'));
  assert.notEqual((await fresh()).me.id,amber);
  assert.equal((await fresh({...data,id:(await fresh()).me.id})).note,null);
  reopened.close();
  assert.equal(sha(readFileSync(copy)),saved);
  return {status:'PASS_WITHIN_SCOPE',sites:results,fixture:'generated SQLite, two synthetic users',
    tables,restoredBeforeWrites:true,rollbackRetainedNewPost:true,mediaCompared:true,
    signout:'simulated session absence only',productionBackup:'NOT_RUN',productionRestore:'NOT_RUN',
    gatewayIntegrity:'INCOMPLETE',retention:'UNKNOWN',published:false};
}
try{console.log(JSON.stringify(await restore(),null,2));}
catch(e){console.error(e.message.slice(0,260),String(e.stack).split('\n').filter(l=>l.includes('restore.mjs:')).slice(0,3));process.exitCode=1;}
finally{rmSync(tmp,{recursive:true,force:true});}
