// node --test journal.test.mjs, with CAW_TECH pointing to a freshly built
// public alpha. All requests stay in memory, after a simulated identity dispatch.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {exampleDB} from '../../night-watch/example-db.mjs';
import {journalMedia} from '../../night-watch/media.mjs';

assert(process.env.CAW_TECH,'Set CAW_TECH to the built cawmmunity.tech directory');
const root=resolve(process.env.CAW_TECH);
const worker=(await import(pathToFileURL(join(root,'dist/server/index.js')))).default;
const origin='https://cawmmunity.tech';
const budget=16*1024*1024;
// A single neutral baseline JPEG block. No borrowed photographs, files or accounts.
function tile(shade=1) {
  const parts=[
    [255,216], [255,219,0,67,0,...Array(64).fill(shade)],
    [255,192,0,17,8,0,1,0,1,3,1,17,0,2,17,0,3,17,0],
    [255,196,0,38,0,1,...Array(15).fill(0),0,16,1,...Array(15).fill(0),0],
    [255,218,0,12,3,1,0,2,0,3,0,0,63,0,3,255,217]
  ];
  return Buffer.from(parts.flat()).toString('base64');
}
const picture={data:tile(),alt:'月 • lantern 🏮'};
const clips=journalMedia();
const audio={kind:'wav',data:clips.base64(clips.voice(new Float32Array([0,.1,-.1,0]))),alt:'bell'};
const post=(body,photos=[],parent=null,board='general')=>({action:'publish',ticket:randomUUID(),body,photos,parent,board});
const mark=(id,action='like',on=true)=>({id,action,on});
const remove=id=>({id,action:'remove'});
const erase=a=>({id:a.id,action:'erase',confirm:a.name});
const profile=(name,portrait=null)=>({action:'profile',name,about:'',portrait});

async function setup(t) {
  const {conn,DB}=exampleDB(root);
  t.after(()=>conn.close());
  const get=(s,...values)=>conn.prepare(s).get(...values);
  const run=(s,...values)=>conn.prepare(s).run(...values);
  const tags=new Set();
  async function call(who,data=null,path='/api/flock',custom={}) {
    const headers=new Headers({Origin:origin,'Sec-Fetch-Site':'same-origin'});
    if (who) {
      const tag=randomUUID();
      assert(!tags.has(tag));
      tags.add(tag);
      headers.set('oai-authenticated-user-id','invented-'+who.name);
      headers.set('X-CAW-Page','16');
      headers.set('X-CAW-Request',tag);
      headers.set('X-CAW-View',String(who.id??'enter'));
      if (who.ctx) headers.set('X-CAW-Context',who.ctx);
    }
    if (data) headers.set('Content-Type','application/json');
    for(const [key,val] of Object.entries(custom)) val===null?headers.delete(key):headers.set(key,val);
    const req=new Request(origin+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
    return worker.fetch(req,{DB});
  }
  async function api(who,data=null,status=200,path='/api/flock',custom={}) {
    const r=await call(who,data,path,custom);
    assert.equal(r.status,status,[data?.action||'GET',path,r.status].join(' '));
    assert.match(r.headers.get('Cache-Control'),/private, no-store/);
    assert.equal(r.headers.get('CDN-Cache-Control'),'no-store');
    const text=await r.text();
    assert.doesNotMatch(text,/invented-|principal|oai-authenticated|X-CAW-Context/);
    return JSON.parse(text);
  }
  async function joinMember(name) {
    const a={name};
    const enter=await call(a,null,'/api/flock?presence');
    assert.equal(enter.status,200);
    a.ctx=enter.headers.get('X-CAW-Context');
    assert.ok(a.ctx);
    a.id=(await enter.json()).viewer;
    assert.equal(a.id,0);
    a.id=(await api(a,profile(name))).viewer;
    assert.ok(a.id>0);
    return a;
  }
  const a=await joinMember('pine'),b=await joinMember('moss');
  const charged=id=>get("SELECT COALESCE(sum(length(CAST(photos AS BLOB))+length(CAST(photo_labels AS BLOB))),0) n FROM notes WHERE author=? AND removed=0 AND photos<>'[]'",id).n;
  const id=ticket=>get('SELECT id FROM notes WHERE request=?',ticket).id;
  // Seed only private SQLite, not the website. Small rows approximate the stored
  // representation of historical posts, including pre-CID captions.
  function prefill(owner,n) {
    const insert=conn.prepare("INSERT INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) VALUES(?,?,?,NULL,?,?,?,?)");
    let rows=[];
    while(n>0) {
      const size=Math.min(n,1024*1024-(n>1024*1024&&n<1024*1024+32?32:0));
      assert(size>=8);
      const media=JSON.stringify(['a'.repeat(size-8)]),label='[""]';
      assert.equal(Buffer.byteLength(media)+Buffer.byteLength(label),size);
      rows.push(insert.run(owner,'earlier','general',1,randomUUID(),media,label).lastInsertRowid);
      n-=size;
    }
    return rows;
  }
  return {a,b,api,call,run,get,charged,prefill,id};
}

test('exact stored UTF-8 allowance, all topics, replies, retries, text and released space',async t=>{
  const {a,b,api,charged,prefill,id,get}=await setup(t);
  const seed=post('start',[picture,audio]);
  await api(a,seed);
  const cost=charged(a.id);
  const saved=get("SELECT photos,photo_labels FROM notes WHERE id=?",id(seed.ticket));
  assert.equal(cost,Buffer.byteLength(saved.photos)+Buffer.byteLength(saved.photo_labels));
  assert(cost>saved.photos.length+saved.photo_labels.length);
  const rows=prefill(a.id,budget-2*cost);
  const reply=post('last',[picture,audio],id(seed.ticket));
  await api(a,reply);
  assert.equal(charged(a.id),budget);
  await api(a,reply);
  assert.equal(charged(a.id),budget);
  await api(a,{...reply,body:'changed'},409);
  await api(a,{...reply,photos:[picture]},409);
  await api(a,{...reply,board:'messages',parent:null},409);
  await api(a,post('another room',[picture],null,'messages'),413);
  await api(a,post('another clip',[audio]),413);
  await api(a,post('words only'));
  assert.equal(charged(a.id),budget);
  await api(b,post('different profile',[picture,audio]));
  assert.equal(charged(b.id),cost);
  await api(b,remove(rows[0]),404);
  assert.equal(charged(a.id),budget);
  await api(a,remove(id(reply.ticket)));
  assert.equal(charged(a.id),budget-cost);
  await api(a,reply,409);
  await api(a,post('freed',[picture,audio],null,'watch'));
  assert.equal(charged(a.id),budget);
  await api(a,erase(a));
  assert.equal(charged(a.id),0);
  assert.equal(charged(b.id),cost);
});

test('one byte over is refused, and a legacy overage never blocks text',async t=>{
  const {api,a,charged,prefill}=await setup(t);
  await api(a,post('seed',[picture]));
  const cost=charged(a.id);
  prefill(a.id,budget-2*cost+1);
  const r=await api(a,post('over',[{...picture,bytes:0,cid:'ignored'}]),413);
  assert.equal(r.error,'Profile media budget exceeded.');
  assert.equal(charged(a.id),budget-cost+1);
  prefill(a.id,cost+11);
  assert.equal(charged(a.id),budget+12);
  await api(a,post('text still works'));
  await api(a,post('image',[picture]),413);
});

test('concurrent writers get only the last free slot, with idempotent retries',async t=>{
  const {a,api,call,charged,prefill}=await setup(t);
  await api(a,post('seed',[picture]));
  prefill(a.id,budget-2*charged(a.id));
  const choices=[post('1',[picture]),post('2',[picture])];
  const replies=await Promise.all(choices.map(note=>call(a,note)));
  const codes=replies.map(r=>r.status);
  assert.deepEqual([...codes].sort(),[200,413]);
  assert.equal(charged(a.id),budget);
  await api(a,choices[codes.indexOf(200)]);
  await api(a,choices[codes.indexOf(413)],413);
  assert.equal(charged(a.id),budget);
});

test('removal and erasure delete only the right reactions and refuse new ones',async t=>{
  const {a,b,api,get,id}=await setup(t);
  const one=post('one'),two=post('two');
  await api(a,one);
  await api(a,two);
  const left=id(one.ticket),right=id(two.ticket);
  const total=note=>get('SELECT count(*) n FROM marks WHERE note=?',note).n;
  for(const kind of ['like','recaw']) {
    await api(a,mark(left,kind),409);
    assert.equal(total(left),kind==='like'?0:1);
    for (const target of [left,right]) {
      await api(b,mark(target,kind));
      await api(b,mark(target,kind));
    }
  }
  assert.equal(total(left),2);
  assert.equal(total(right),2);
  await api(b,remove(left),404);
  assert.equal(total(left),2);
  await api(a,remove(left));
  assert.equal(total(left),0);
  assert.equal(total(right),2);
  await api(b,mark(left),404);
  await api(b,mark(left,'recaw'),404);
  await api(b,mark(right,'recaw',false));
  assert.equal(total(right),1);
  await api(b,mark(right,'recaw',true));
  await api(a,erase(a));
  assert.equal(total(right),0);
});

test('removal is all or nothing if cleaning up reactions fails',async t=>{
  const {api,a,b,id,run,get,charged}=await setup(t);
  const item=post('still here',[picture]);
  await api(a,item);
  const note=id(item.ticket),before=charged(a.id);
  await api(b,mark(note));
  run("CREATE TRIGGER stop_cleanup BEFORE DELETE ON marks BEGIN SELECT RAISE(ABORT,'simulate interruption'); END");
  await api(a,remove(note),503);
  assert.equal(get('SELECT removed FROM notes WHERE id=?',note).removed,0);
  assert.equal(charged(a.id),before);
  assert.equal(get('SELECT count(*) n FROM marks WHERE note=?',note).n,1);
  run('DROP TRIGGER stop_cleanup');
  await api(a,remove(note));
  assert.equal(charged(a.id),0);
});

test('photos and portraits revalidate privately. Missing or changed bytes never return stale 304',async t=>{
  const {a,api,call,id,run}=await setup(t);
  await api(a,profile(a.name,tile()));
  const item=post('image and sound',[picture,audio]);
  await api(a,item);
  const photo='/api/photo/'+id(item.ticket)+'/0', portrait='/api/portrait/'+a.id+'?v=1';
  const check=async path=>{
    const r=await call(null,null,path);
    assert.equal(r.status,200);
    const tag=r.headers.get('ETag');
    assert.match(tag,/^"b[a-z2-7]+"$/);
    assert.match(r.headers.get('Cache-Control'),/private, no-cache, max-age=0, must-revalidate/);
    assert.equal(r.headers.get('CDN-Cache-Control'),'no-store');
    assert.equal(r.headers.get('Content-Type'),'image/jpeg');
    assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
    assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'),tile());
    const valid=await call(null,null,path,{'If-None-Match':'"miss", W/'+tag});
    assert.equal(valid.status,304);
    assert.equal(valid.headers.get('ETag'),tag);
    assert.equal(valid.headers.get('CDN-Cache-Control'),'no-store');
    assert.equal((await valid.arrayBuffer()).byteLength,0);
    assert.equal((await call(null,null,path,{'If-None-Match':'"no"'})).status,200);
    return {'If-None-Match':tag};
  };
  const validator=await check(photo);
  await check(portrait);
  const clip=await call(null,null,photo.slice(0,-1)+'1',{'If-None-Match':'*'});
  assert.equal(clip.status,200);
  assert.equal(clip.headers.get('Content-Type'),'application/octet-stream');
  assert.equal(clip.headers.get('ETag'),null);
  assert.match(clip.headers.get('Cache-Control'),/no-store/);
  await api(a,profile(a.name,tile(2)));
  assert.equal((await call(null,null,portrait,validator)).status,200);
  await api(a,profile(a.name,''));
  assert.equal((await call(null,null,portrait,validator)).status,404);
  run("UPDATE notes SET photos=json_set(photos,'$[0]',?) WHERE id=?",tile(2),id(item.ticket));
  assert.equal((await call(null,null,photo,validator)).status,404);
  run("UPDATE notes SET photo_labels=? WHERE id=?",JSON.stringify(['old caption','old']),id(item.ticket));
  assert.equal((await call(null,null,photo,validator)).status,200);
  await api(a,remove(id(item.ticket)));
  assert.equal((await call(null,null,photo,validator)).status,404);
});

test('rate limit, cross-topic parent, duplicate, erase, and public read boundaries still hold',async t=>{
  const {a,b,api,id,get}=await setup(t);
  const seed=post('one');
  await api(a,seed);
  await api(b,post('wrong',[],id(seed.ticket),'watch'),409);
  await api(b,post('reply',[],id(seed.ticket)));
  const reads=await api(null,null,200,'/api/flock?board=watch');
  assert.equal(reads.posts.length,0);
  await api(null,null,409,'/api/flock?board=watch&post='+id(seed.ticket));
  for(let i=0;i<11;i++) await api(a,post('message '+i));
  await api(a,seed);
  await api(a,post('thirteenth'),429);
  assert.equal(get('SELECT count(*) n FROM notes WHERE author=?',a.id).n,12);
  await api(a,remove(id(seed.ticket)));
  await api(b,post('reply',[],id(seed.ticket)),409);
  await api(a,erase(a));
  await api(a,post('signed out'),409);
});

test('private contexts stay separate and public visits never acquire viewer capabilities',async t=>{
  const {a,b,api,call}=await setup(t);
  const guest=await api(null,null,200,'/api/flock',{'oai-authenticated-user-id':'invented-pine'});
  assert.equal(guest.signedIn,false);
  assert.equal(guest.me,null);
  assert.equal((await api(a)).me.name,'pine');
  assert.equal((await api(b)).me.name,'moss');
  const wrong=await call({...b,ctx:a.ctx},post('mismatch'));
  assert.equal(wrong.status,409);
  assert.equal(wrong.headers.get('X-CAW-Reset'),'1');
  await api(null,post('unsigned'),409);
  await api(a,post('wrong origin'),403,'/api/flock',{Origin:'https://example.invalid'});
  await api(a,post('wrong page'),409,'/api/flock',{'X-CAW-Page':'15'});
  await api(b,post('no identity'),401,'/api/flock',{'oai-authenticated-user-id':null});
  await api(b,post('other site'),409,'/api/flock',{'Sec-Fetch-Site':'cross-site'});
  await api(a,post('other person'),409,'/api/flock',{'X-CAW-View':String(b.id)});
  assert.equal((await api(null)).posts.length,0);
});

test('malformed media and invalid requests do not consume storage or alter posts',async t=>{
  const {a,api,charged}=await setup(t);
  await api(a,post('bad',[{...picture,data:btoa('<svg/>')}]),400);
  await api(a,post('bad',[{...audio,kind:'svg'}]),400);
  await api(a,post('bad',[{...picture,alt:'x'.repeat(241)}]),400);
  await api(a,post('',Array(5).fill(picture)),400);
  await api(a,post('x'.repeat(421)),400);
  assert.equal(charged(a.id),0);
  assert.equal((await api(null)).posts.length,0);
});
