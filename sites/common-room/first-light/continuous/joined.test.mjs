// Fictional website users only. No calls leave the built Worker and in-memory SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,post,mark,remove,erase,picture,audio,root} from '../journal-lab.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const long=(parts,board='feed',parent=null,photos=[],ticket=randomUUID())=>
  ({action:'publishThread',ticket,board,parent,parts,approved:true,photos});
const parts=['\n'+'絵'.repeat(410)+'\n\n',' 👩🏽‍💻 hello אבג\n<mark>text</mark>  '];
const whole=parts.join('');
const read=(s,q='')=>s.api(null,null,200,'/api/flock?'+q,{'X-CAW-View':'public','X-CAW-Request':randomUUID()});
const count=s=>s.get('SELECT count(*) n FROM notes').n;
test('appending the migration to a populated database preserves previous ids, author, references and text',()=>{
  const conn=new DatabaseSync(':memory:');
  try{
    const names=readdirSync(join(root,'drizzle')).sort();
    assert.equal(names.pop(),'0003_thread_sizes.sql');
    for(const f of names)conn.exec(readFileSync(join(root,'drizzle',f),'utf8'));
    conn.exec('PRAGMA foreign_keys=OFF');
    conn.exec("INSERT INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) VALUES(1,'1/2','general',NULL,1,'one','[]','[]'),(1,'2/2','general',1,2,'two','[]','[]')");
    const old=()=>conn.prepare('SELECT id,author,body,board,parent,stamp,request,photos,photo_labels FROM notes ORDER BY id').all();
    const before=old();
    conn.exec(readFileSync(join(root,'drizzle','0003_thread_sizes.sql'),'utf8'));
    assert.deepEqual(old(),before);
    assert.equal(conn.prepare('SELECT count(*) n FROM notes WHERE thread_sizes IS NULL').get().n,2);
  }finally{conn.close()}
});
test('no joined publication without sign-in, same origin, explicit approval and a valid reviewed array',async t=>{
  const s=await setup(t),{a,api,call}=s;
  const full='a'.repeat(420);
  const d=long(parts);
  assert.equal((await call(null,d)).status,409);
  assert.equal((await call(a,d,'/api/flock',{'oai-authenticated-user-id':null})).status,401);
  const ready=await call(null,null,'/api/flock?presence=1&parts=1');
  assert.equal(ready.headers.get('X-CAW-Parts'),'420x12');
  assert.deepEqual(await ready.json(),{signedIn:false,viewer:0});
  assert.equal((await call(a,d,'/api/flock',{Origin:'https://example.invalid'})).status,403);
  assert.equal((await call(a,d,'/api/flock',{'X-CAW-Context':null})).status,409);
  for(const data of [{...d,approved:false},{...d,approved:undefined},{...d,approved:'yes'},{...d,body:'swap'},{...d,board:'unknown'},
      {...post('short'),parts},{...post('short'),approved:true},post(whole),long([]),long(['a','b']),long([full,{}]),
      long([full+'\ud800','text']),long([full,'\u0301next']),long([full,'\u0000b']),long([full,' \n']),long([full+'a','b']),
      long(Array(13).fill(full)),long(parts,'general',null,[{data:'<script>',alt:'text'}])]){
    await api(a,data,400);
  }
  assert.equal(count(s),0);
});
test('one public card and one exact owner export with images, audio, retries and conflicting reuse',async t=>{
  const s=await setup(t),{a,b,api,get,id}=s;
  const d=long(parts,'feed',null,[picture,audio]);
  await api(a,d);
  await api(a,d);
  assert.equal(count(s),1);
  const rootID=id(d.ticket);
  const note=get('SELECT body,thread_sizes FROM notes WHERE id=?',rootID);
  assert.equal(note.body,whole);
  const sizes=parts.map(p=>[...p].length);
  assert.deepEqual(JSON.parse(note.thread_sizes),sizes);
  const list=await read(s,'fold=1');
  assert.equal(list.posts.length,1);
  assert.equal(list.posts[0].body,whole);
  assert.equal(list.posts[0].id,rootID);
  assert(!('thread_sizes' in list.posts[0]));
  const exportOne=async who=>(await api(who,{action:'export',id:who.id,after:0})).note;
  const answer=await exportOne(a);
  assert.equal(await exportOne(b),null);
  assert.deepEqual(answer.partSizes,sizes);
  assert.equal(answer.photos.length,2);
  assert.equal(answer.body,whole);
  await api(a,{...d,parts:[parts[0].slice(0,-1),'\n'+parts[1]]},409);
  await api(a,{...d,parts:[parts[0],'new message']},409);
  await api(a,{...d,photos:[]},409);
  await api(a,{...d,board:'general'},409);
  await api(b,mark(rootID));
  const profile=await read(s,'profile=pine&section=posts&fold=1');
  assert.equal(profile.posts[0].body,whole);
  assert.equal(count(s),1);
});
test('Board and Journal replies have one parent, one author, one count, no cross-topic leakage',async t=>{
  const s=await setup(t),{a,b,api,id}=s;
  const one=long(parts,'workshop');
  await api(a,one);
  const top=id(one.ticket);
  const two=long(['w'.repeat(350),'⭐'.repeat(271)],'workshop',top);
  await api(b,two);
  await api(b,two);
  const child=id(two.ticket);
  assert.equal(count(s),2);
  await api(b,long(parts,'general',top),409);
  await api(b,long(parts,'workshop',99999),409);
  for(const q of ['fold=1','board=workshop&fold=1']){
    const rows=(await read(s,q)).posts;
    assert.deepEqual(rows.map(p=>[p.id,p.body,p.replies,p.descendants]),[[top,whole,1,1]]);
  }
  assert.deepEqual((await read(s,'board=general&fold=1')).posts,[]);
  const branch=await read(s,'fold=1&branch='+top+'&until='+child);
  assert.deepEqual(branch.posts.map(p=>[p.id,p.inReplyTo.id,p.body,p.name]),[[child,top,two.parts.join(''),'moss']]);
  assert.equal((await read(s,'post='+child)).focus.body,two.parts.join(''));
  await api(b,remove(top),404);
  await api(a,remove(top));
  assert.equal(s.get('SELECT body FROM notes WHERE id=?',top).body,'');
  assert.deepEqual(JSON.parse(s.get('SELECT thread_sizes FROM notes WHERE id=?',top).thread_sizes),[0,0]);
  assert.equal((await read(s,'post='+child)).focus.body,two.parts.join(''));
  await api(a,one,409);
  await api(b,erase(b));
  assert.equal(s.get('SELECT thread_sizes FROM notes WHERE id=?',child).thread_sizes,null);
});
test('the existing per-minute allowance counts parts, including removed posts and short posts',async t=>{
  const s=await setup(t),{a,b,api,id,run}=s;
  const twelve=long(Array(12).fill('🌿'.repeat(420)));
  await api(a,twelve);
  await api(a,twelve);
  await api(a,post('one too many'),429);
  await api(a,remove(id(twelve.ticket)));
  await api(a,post('still too many'),429);
  await api(b,post('short'));
  await api(b,long(twelve.parts),429);
  run('UPDATE notes SET stamp=1');
  await api(a,post('short again'));
  assert.equal(count(s),3);
});
test('a rejected insert leaves no detached fragment and the original ticket remains retryable',async t=>{
  const s=await setup(t),{a,api,call,run}=s;
  run("CREATE TRIGGER stop_here BEFORE INSERT ON notes BEGIN SELECT RAISE(ABORT,'simulated local interruption'); END");
  const data=long(parts);
  const reply=await call(a,data);
  assert(reply.status>=500);
  assert.equal(count(s),0);
  run('DROP TRIGGER stop_here');
  await api(a,data);
  assert.equal(count(s),1);
});
