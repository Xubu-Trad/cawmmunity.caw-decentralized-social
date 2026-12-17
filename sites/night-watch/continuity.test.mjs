// Adjacent releases, one in-memory database. No real sign-in, persistent
// tables, HTTP listener or network request. Run both compiled Workers.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {exampleDB} from './example-db.mjs';
import {journalMedia} from './media.mjs';

const origin='https://cawmmunity.tech', domain='cawmmunity.tech';
const {READING13,READING_PAIR,CAW_SAMPLES}=process.env;
assert(READING13&&READING_PAIR&&CAW_SAMPLES,'Set READING13, READING_PAIR and CAW_SAMPLES');
const site=pair=>resolve(pair,domain);
const source=pair=>pathToFileURL(join(site(pair),'dist/server/index.js'));
const old=(await import(source(READING13))).default;
const next=(await import(source(READING_PAIR))).default;
const fresh=(await import(source(READING_PAIR).href+'?restart')).default;
assert.notEqual(old,next);
assert.notEqual(next,fresh);
const {conn,DB}=exampleDB(site(READING13));
const clips=journalMedia();
const image={alt:'Lantern',data:readFileSync(join(CAW_SAMPLES,'tower.jpg')).toString('base64')};
const voice={kind:'wav',alt:'Bell',data:clips.base64(clips.voice(new Float32Array([0.1,0,0.1,0])))};
const message=(body,parent=null,photos=[])=>({action:'publish',board:'feed',body,parent,photos,ticket:randomUUID()});
const call=async (worker,subject,view,body,path='/api/flock',status=200)=>{
  const headers=new Headers({'Sec-Fetch-Site':'same-origin',Origin:origin});
  if(subject)headers.set('oai-authenticated-user-id','fictional-'+subject);
  if(view!==null){
    headers.set('X-CAW-View',String(view));
    headers.set('X-CAW-Request',randomUUID());
  }
  if(body)headers.set('Content-Type','application/json');
  const res=await worker.fetch(new Request(origin+path,{method:body?'POST':'GET',
    headers,body:body?JSON.stringify(body):undefined}),{DB});
  assert.equal(res.status,status,path+' '+(body?.action||'GET'));
  assert.match(res.headers.get('Cache-Control'),/private, no-store/);
  if(view!==null)assert.equal(res.headers.get('X-CAW-Request'),headers.get('X-CAW-Request'));
  if(!path.startsWith('/api/flock'))return res;
  const result=await res.json();
  if(status===200){
    assert(!JSON.stringify(result).includes('fictional-'));
    assert(!Object.hasOwn(result,'principal'));
  }
  return result;
};
const exportAll=async (worker,subject,id)=>{
  const entries=[];
  for (let after=0;entries.length<10;){
    const step=await call(worker,subject,worker===old?null:id,{action:'export',after,id});
    entries.push(step);
    if(!step.note)return entries;
    assert(step.note.id>after);
    after=step.note.id;
  }
  assert.fail('unbounded export');
};
test('keep active Journal data across an update, a stale tab and a compatible service restart',async t=>{
  t.after(()=>conn.close());
  const migrations=pair=>{
    const loc=join(site(pair),'drizzle');
    return readdirSync(loc).sort().map(name=>[name,readFileSync(join(loc,name),'utf8')]);
  };
  await t.test('the release needs no change to the existing store',()=>{
    assert.equal(migrations(READING13).length,2);
    assert.deepEqual(migrations(READING_PAIR),migrations(READING13));
  });
  const before=[];
  await t.test('create original names, portraits, an image, reply, follow, like and reCAW',async()=>{
    for(const name of ['elm','reed'])
      await call(old,name,null,{action:'profile',name,portrait:image.data,about:name+' at dawn'});
    await call(old,'elm',null,message('First light',null,[image]));
    await call(old,'reed',null,message('The next morning',1));
    for(const action of ['follow','like','recaw'])await call(old,'reed',null,{action,id:1,on:true});
    for(const [i,name] of ['elm','reed'].entries())before.push(await exportAll(old,name,i+1));
    assert.deepEqual(before[0][0].note.photo_labels,['Lantern']);
    assert.deepEqual(before[1][0].following,['elm']);
    assert.equal(before[1][0].reactions.length,2);
    assert.equal(before[1][0].note.parent,1);
  });
  await t.test('anonymous old tabs get no account controls and must reload before a new write',async()=>{
    const plain=await call(next,'elm',null);
    assert.deepEqual([plain.signedIn,plain.me],[false,null]);
    assert.deepEqual(plain.posts[1].photos,['Lantern']);
    assert.equal(plain.posts[1].replies,1);
    assert.equal(plain.posts[1].likes,1);
    assert.equal(plain.posts[1].shares,1);
    assert.equal(plain.posts[1].followed,0);
    await call(next,'elm',null,message('Reload first'),'/api/flock',409);
    for(const [i,name] of ['elm','reed'].entries()){
      assert.equal((await call(next,name,'enter')).me.name,name);
      assert.deepEqual(await exportAll(next,name,i+1),before[i]);
    }
    const link=await call(next,'reed',2,null,'/api/flock?post=1');
    assert.equal(link.focus.followed,1);
    assert.equal(link.focus.liked,1);
    assert.equal(link.focus.shared,1);
    assert.deepEqual(link.focus.media,[null]);
    assert.deepEqual(link.posts.map(p=>p.id),[2]);
    for(const [path,imageBytes] of [['/api/photo/1/0',before[0][0].note.photos[0]],['/api/portrait/1',image.data]]) {
      const res=await call(next,null,null,null,path);
      assert.equal(res.headers.get('Content-Type'),'image/jpeg');
      assert.equal(Buffer.from(await res.arrayBuffer()).toString('base64'),imageBytes);
    }
  });
  const mixed=message('Ring the bell',1,[image,voice,{...image,alt:'Reflection'}]);
  await t.test('a prior renderer can request only the JPEG prefix without renumbering media',async()=>{
    await call(next,'reed',2,mixed);
    await call(next,'elm',1,message('Chime',3,[voice]));
    const list=await call(next,'reed',null,null,'/api/flock?post=3');
    assert.equal(list.focus.id,3);
    assert.deepEqual(list.focus.photos,['Lantern']);
    assert(!Object.hasOwn(list.focus,'media'));
    assert.deepEqual(list.posts[0].photos,[]);
    assert.equal(list.posts[0].body,'Chime');
    const full=await call(next,null,'public',null,'/api/flock?post=3');
    assert.deepEqual(full.focus.photos,['Lantern','Bell','Reflection']);
    assert.deepEqual(full.focus.media.map(m=>m.kind),['jpg','wav','jpg']);
    for (const [i,meta] of full.focus.media.entries()){
      const res=await call(next,null,null,null,'/api/photo/3/'+i);
      assert.equal(res.headers.get('Content-Type'),i===1?'application/octet-stream':'image/jpeg');
      assert.equal(res.headers.get('Content-Disposition'),i===1?'attachment':'inline');
      assert.equal(await clips.cid(new Uint8Array(await res.arrayBuffer())),meta.cid);
    }
  });
  await t.test('two owner exports, idempotent retry, account separation and removal after restart',async()=>{
    const a=await exportAll(next,'elm',1),b=await exportAll(next,'reed',2);
    assert.deepEqual(a[0],before[0][0]);
    assert.deepEqual(b[0],before[1][0]);
    assert.equal(b[1].note.id,3);
    assert.equal(a[1].note.id,4);
    await call(fresh,'reed',2,mixed);
    assert.deepEqual(await exportAll(fresh,'elm',1),a);
    assert.deepEqual(await exportAll(fresh,'reed',2),b);
    await call(fresh,'reed',2,{action:'export',id:1,after:0},'/api/flock',409);
    await call(fresh,'elm',1,{action:'remove',id:4});
    await call(fresh,null,null,null,'/api/photo/4/0',404);
    assert.deepEqual((await exportAll(fresh,'elm',1)),before[0]);
    assert.deepEqual(await exportAll(fresh,'reed',2),b);
    assert.equal((await call(fresh,null,'public',null,'/api/flock?post=3')).focus.replies,0);
    assert.equal(conn.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  });
});
