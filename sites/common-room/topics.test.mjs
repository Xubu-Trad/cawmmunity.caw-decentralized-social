// node --test topics.test.mjs with CAW_PAIR set to a new, local build.
// No server is started. A fresh in-memory copy of the existing schema only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {exampleDB} from '../clear-light/example-db.mjs';
const path=resolve(process.env.CAW_PAIR,'cawmmunity.tech');
const {default:worker}=await import(pathToFileURL(join(path,'dist/server/index.js')));
const {conn,DB}=exampleDB(path,'tech');
const invented='loopback-only-qa-visitor';
const seed=createHash('sha256').update('CAW.web.v1/'+invented).digest('hex');
conn.prepare("INSERT INTO hunters(principal,name,about) VALUES(?,'mockbird','')").run(seed);
const make=conn.prepare('INSERT INTO notes(author,board,parent,body,request,stamp) VALUES(1,?,?,?,?,?)');
const slugs=["commons","following","threads","conversation","compose","profile","workshop","review","crossing","archive","watch","messages","before-transfer","former-owner","pending-recovery","shared-history","inherited","saved","handoff-review","handoff-receipt","handoff-history","confirmed","attested","archive-recovery","third-owner","flock","flight","palette","custom"];
for(const mode of ['feed','general',...slugs]){
  const id=Number(make.run(mode,null,'a '+mode,randomUUID(),1).lastInsertRowid);
  make.run(mode,id,'reply '+mode,randomUUID(),2);
}
const current=Number(make.run('commons',null,'new thread',randomUUID(),3).lastInsertRowid);
const later=Number(make.run('commons',current,'only child',randomUUID(),4).lastInsertRowid);
// Simulate a stale, inconsistent database row. It must not enter the thread,
// and it must not increment the apparent number of replies on that thread.
make.run('watch',current,'stray',randomUUID(),5);
for(let n=0;n<55;n++)for(const slug of ['watch','commons'])make.run(slug,null,'p'+n,randomUUID(),n+10);
let ctx;
async function call(query,status=200,view='public',body=null){
  const origin='https://cawmmunity.tech';
  const headers={'X-CAW-View':view,'X-CAW-Page':'16','X-CAW-Request':randomUUID(),
    'OAI-Authenticated-User-ID':invented,'Content-Type':'application/json',origin};
  if(view==='1'&&ctx)headers['X-CAW-Context']=ctx;
  const resp=await worker.fetch(new Request(origin+'/api/flock?'+query,
    {method:body?'POST':'GET',body:body?JSON.stringify(body):null,headers}),{DB});
  const value=await resp.json();
  assert.equal(resp.status,status,query+' '+JSON.stringify(value).slice(0,95));
  assert.match(resp.headers.get('Cache-Control'),/private, no-store/);
  assert.equal(resp.headers.get('CDN-Cache-Control'),'no-store');
  if(view==='enter')ctx=resp.headers.get('X-CAW-Context');
  if(view==='public'){
    assert(!value.me&&!value.signedIn);
    assert(!resp.headers.has('X-CAW-Context'));
  }
  return value;
}
for(const slug of slugs)test('one topic /'+slug+'/',async()=>{
  let cursor='',pages=0,count=0;
  for(;;){
    assert(pages++<4);
    const result=await call('board='+slug+cursor);
    assert(!result.focus);
    for(const post of result.posts){
      assert.equal(post.board,slug);count++;
      if(post.id===current)assert.equal(post.replies,1);
    }
    if(!result.more)break;
    cursor='&before='+result.posts.at(-1).id;
  }
  assert.equal(count,{watch:58,commons:59}[slug]||2);
});
test('unscoped posts and public questions do not enter the first topic',async()=>{
  for(const s of ['feed','general']){
    const a=await call('board='+s);
    assert.equal(a.posts.length,2);assert(a.posts.every(x=>x.board===s));
  }
});
test('parent, child and filter must agree even for a pinned link',async()=>{
  for(const name of ['','board=commons&']){
    const q=await call(name+'post='+current);assert.equal(q.focus.id,current);
    assert.deepEqual(q.posts.map(x=>x.id),[later]);assert.equal(q.focus.replies,1);
  }
  await call('board=watch&post='+current,409);
  await call('board=commons&post=99999',409);
  for(const q of ['board=','board=no-such-board','board=commons&board=workshop','post=','post=0',
    'post=2&post=3','threads&threads=1','profile=mockbird&profile=mockbird','before=1&before=2'])
    await call(q,400);
});
test('a new post can only reply to a parent in its own topic',async()=>{
  await call('',200,'enter');assert(ctx);
  const body={action:'publish',board:'workshop',parent:current,body:'practice',photos:[],ticket:randomUUID()};
  await call('',409,'1',body);
  await call('',200,'1',{...body,board:'commons'});
  const response=await call('post='+current);
  assert.equal(response.posts.length,2);
  assert.equal(response.posts[0].body,'practice');
  assert(response.posts.every(p=>p.board==='commons'));
});
