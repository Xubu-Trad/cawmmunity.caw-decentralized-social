// Application invariants at the boundary AFTER hosted identity verification.
// There are no network calls, real accounts or user content in this suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
const dir=process.env.PAIR;
assert(dir&&JSON.parse(readFileSync(join(dir,'release.json'))).edition.startsWith('Reading 16'));
const {flockAPI}=await import(pathToFileURL(join(dir,'cawmmunity.tech','flock-api.mjs')));

const principal=id=>createHash('sha256').update('CAW.web.v1/'+id).digest('hex');
const profiles=new Map(['paper','ink'].map((name,i)=>[principal('test-'+name),
  {id:i+1,name,about:'sample',picture:0,revision:1}]));
function fixture() {
  const queries=[];
  return {
    queries,
    prepare(q) {
      return {bind(...params) {
        queries.push(q);
        return {
          first:async()=>q.includes('WHERE principal=?')?profiles.get(params[0]):null,
          all:async()=>({results:[]}),
          run:async()=>({meta:{changes:1}})
        };
      }};
    }
  };
}
async function call({page="16",binding,siteUser,view,action,path='',tag=randomUUID(),origin='https://cawmmunity.tech',fetchSite='same-origin',db=fixture()}={}) {
  if(siteUser && view!==undefined && !['enter','public'].includes(view) && binding===undefined){
    binding=(await call({siteUser,view:'enter',path:'?presence=1'})).context;
  }
  const headers=new Headers({'Content-Type':'application/json',Origin:origin,'Sec-Fetch-Site':fetchSite});
  if (binding) headers.set('X-CAW-Context',binding);
  if (page) headers.set('X-CAW-Page',page);
  if (siteUser) headers.set('oai-authenticated-user-id','test-'+siteUser);
  if (tag) headers.set('X-CAW-Request',tag);
  if (view!==undefined) headers.set('X-CAW-View',String(view));
  const response=await flockAPI(new Request('https://cawmmunity.tech/api/flock'+path,{
    method:action?'POST':'GET',headers,body:action?JSON.stringify(action):undefined
  }),db);
  const text=await response.text();
  assert.doesNotMatch(text,/test-(?:paper|ink)|principal|oai-authenticated|cookie|session|@sites\.test/i);
  assert.match(response.headers.get('Cache-Control'),/private, no-store/);
  assert.equal(response.headers.get('CDN-Cache-Control'),'no-store');
  assert.match(response.headers.get('Vary'),/Cookie.*X-CAW-View.*X-CAW-Request/i);
  if (tag?.length===36) assert.equal(response.headers.get('X-CAW-Request'),tag);
  return {context:response.headers.get("X-CAW-Context"),http:response.status,reset:response.headers.has('X-CAW-Reset'),body:JSON.parse(text),queries:db.queries};
}
test('a visit never opts into an existing host identity',async()=>{
  for(const siteUser of [undefined,'paper','ink']) {
    for(const view of [undefined,'public']){
      const {body,http,queries}=await call({siteUser,view});
      assert.equal(http,200);
      assert.deepEqual([body.signedIn,body.me],[false,null]);
      assert(!queries.some(q=>q.includes('WHERE principal=?')));
    }
  }
});
test('explicit sign-in reads only the current host user and returns a public profile',async()=>{
  const db=fixture();
  const all=await Promise.all(Array.from({length:30},(_,i)=>call({
    db,siteUser:['paper','ink',undefined][i%3],view:'enter'
  })));
  for(const [i,{http,body}] of all.entries()) {
    if(i%3===2) {assert.equal(http,401);assert(!body.me);}
    else {assert.equal(http,200);assert.equal(body.me.id,i%3+1);}
  }
});
test('no authorization comes from storage or the public account number',async()=>{
  for(const view of ['enter',1,2,0]){
    assert.equal((await call({view})).http,401);
    const r=await call({view,action:{action:'publish'}});
    assert([401,409].includes(r.http));
    assert.equal(r.queries.length,0);
  }
});
test('changed account suppresses the previous view and blocks every mutation before reading form data',async()=>{
  for(const action of [null,'profile','publish','follow','like','recaw','remove','export','erase']) {
    const r=await call({siteUser:'ink',view:1,action:action?{action,id:1}:undefined});
    assert.equal(r.http,409);
    assert(r.reset);
    assert.equal(r.queries.length,1);
    assert.match(r.queries[0],/^SELECT .*WHERE principal=\?/);
    assert(!r.body.me);
  }
});
test('a public, old, unbound or unrelated origin write cannot persist',async()=>{
  for(const opts of [{view:undefined},{view:'public'},{view:'enter'},{tag:null},{tag:'stale'},
     {origin:'https://example.invalid'},{fetchSite:'cross-site'}]) {
    const r=await call({siteUser:'paper',view:1,action:{action:'like',id:4,on:true},...opts});
    assert([403,409].includes(r.http));
    assert(r.queries.every(q=>/^SELECT/.test(q)));
  }
});
test('registration, signed-out and registered visitors remain distinct',async()=>{
  const check=(siteUser,view)=>call({siteUser,view,path:'?presence=1'});
  assert.deepEqual((await check('other','enter')).body,{signedIn:true,viewer:0});
  assert.deepEqual((await check('ink',2)).body,{signedIn:true,viewer:2});
  assert.deepEqual((await check('paper','public')).body,{signedIn:false,viewer:0});
  assert.equal((await check('ink',0)).http,409);
  assert.equal((await check(undefined,2)).http,401);
});
test('an active matching author retains ordinary write ability',async()=>{
  const r=await call({siteUser:'paper',view:1,action:{action:'like',id:5,on:true}});
  assert.equal(r.http,200);
  assert(r.queries.some(q=>/^INSERT/.test(q)));
});

test('prior pages have to reload before resuming a profile or editing after upgrade',async()=>{
  for(const page of ['', '14','15']){
    const guest=await call({siteUser:'paper',view:'public',page});
    assert.equal(guest.http,200);
    assert.equal(guest.body.signedIn,false);
    for (const view of ['enter',1,0]) {
      for (const action of [undefined,{action:'export',id:1},{action:'profile'}, {action:'publish'}]) {
        const r=await call({siteUser:'paper',view,action,page});
        assert.equal(r.http,409);
        assert.equal(r.reset,true);
        assert.deepEqual(r.queries,[]);
        assert.equal(r.body.me,undefined);
      }
    }
  }
});

test('an account without a profile cannot inherit a different visitor’s unfinished form',async()=>{
  const a=await call({siteUser:'north',view:'enter'});
  const b=await call({siteUser:'south',view:'enter'});
  assert.notEqual(a.context,b.context);
  for(const siteUser of ['north','south']){
    const other=siteUser==='north'?b:a;
    for(const action of [undefined,{action:'profile',name:'sample',portrait:null,about:'never save'}]){
      const v=await call({siteUser,view:0,action,binding:other.context});
      assert.deepEqual([v.http,v.reset,v.queries.length,v.context],[409,true,0,null]);
    }
  }
});
test('the extra check cannot authenticate, identify a public visitor or survive an unrelated sign-in',async()=>{
  const a=await call({siteUser:'ink',view:'enter'}),b=await call({siteUser:'ink',view:'enter'});
  assert.notEqual(a.context,b.context);
  assert.match(a.context,/^[0-9a-f-]{36}\.[a-f0-9]{64}$/);
  assert(!a.context.includes(principal('test-ink')));
  assert(!JSON.stringify(a.body).includes(a.context));
  const orphan=await call({view:2,binding:a.context});
  assert.equal(orphan.http,401);
  for(const siteUser of [undefined,'ink','paper']){
    const g=await call({siteUser,view:'public',binding:a.context});
    assert.deepEqual([g.context,g.body.me,g.body.signedIn],[null,null,false]);
  }
  for(const binding of [null,'a',b.context.slice(0,-1),a.context.slice(0,37)+b.context.slice(37),a.context+'x']){
    const mismatch=await call({siteUser:'ink',view:2,binding});
    assert.deepEqual([mismatch.http,mismatch.reset,mismatch.queries.length],[409,true,0]);
  }
});
test('mismatched context stops every subsequent account action before SQL',async()=>{
  const {context}=await call({siteUser:'ink',view:'enter'});
  for(const action of ['profile','publish','follow','like','recaw','remove','export','erase']){
    const response=await call({siteUser:'paper',view:1,binding:context,action:{action}});
    assert.deepEqual([response.http,response.reset,response.queries],[409,true,[]]);
  }
});
