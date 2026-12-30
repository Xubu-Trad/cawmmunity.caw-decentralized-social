// Reading 17.4.13. Only fictional profiles, local SQLite and the built worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,post,mark,remove} from './journal-lab.mjs';
const read=(s,query='',user=null,status=200)=>s.api(user,null,status,'/api/flock?'+query,
  user?{}:{'X-CAW-View':'public','X-CAW-Request':randomUUID()});
const ids=r=>r.posts.map(p=>p.id);
async function write(s,person,text,parent=null,board='general'){
  const data=post(text,[],parent,board);
  await s.api(person,data);
  return s.id(data.ticket);
}
function past(s,person,parent=null,board='general'){
  return s.run("INSERT INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) VALUES(?,?,?,?,?,?,?,?)",
    person.id,'from a previous release',board,parent,1,randomUUID(),'[]','[]').lastInsertRowid;
}
test('One card per conversation across writers, old records, new replies and topics',async t=>{
  const s=await setup(t),{a,b}=s;
  const topic=past(s,a);
  const second=past(s,b,topic);
  const board=await write(s,b,'A separate topic',null,'workshop');
  const third=await write(s,a,'This is a reply to a reply',second);
  const latest=await read(s,'fold=1');
  assert.deepEqual(ids(latest),[topic,board]);
  assert.equal(latest.posts[0].descendants,2);
  assert.equal(latest.posts[0].replies,1);
  assert.equal(latest.posts[0].latest,third);
  const rows=await read(s,'fold=1&branch='+topic+'&until='+third);
  assert.deepEqual(ids(rows),[second,third]);
  assert.deepEqual(rows.posts.map(x=>[x.depth,x.root,x.inReplyTo.id]),[[1,topic,topic],[2,topic,second]]);
  assert.deepEqual(ids(await read(s,'threads=1&fold=1')),[topic]);
  assert.deepEqual(ids(await read(s,'board=workshop&fold=1')),[board]);
  assert.deepEqual(ids(await read(s,'board=workshop&fold=1&branch='+topic+'&until='+third)),[]);
  assert.deepEqual(ids(await read(s,'fold=1&post='+topic)),[second]);
  assert.deepEqual(ids(await read(s,'fold=1&post='+second)),[third]);
  // Old clients and mark confirmations must retain the old read shape.
  const legacy=await read(s,'');
  assert.deepEqual(ids(legacy),[third,board,second,topic]);
  assert(!legacy.posts.some(x=>'latest' in x||'descendants' in x));
  const quote=await write(s,b,'> @pine · #journal/post/'+topic+'\nA standalone quote');
  assert.deepEqual(ids(await read(s,'fold=1')),[quote,topic,board]);
});
test('A recent reply lifts its old root once. The next page keeps the same cutoff.',async t=>{
  const s=await setup(t),{a,b}=s,root=past(s,a);
  const rest=Array.from({length:42},()=>past(s,b));
  const bump=past(s,a,root);
  const one=await read(s,'fold=1');
  assert(one.more);
  assert.equal(one.posts[0].latest,bump);
  assert.equal(one.posts[0].id,root);
  past(s,a,rest[0]);
  const two=await read(s,'fold=1&before='+one.posts.at(-1).latest+'&until='+one.posts[0].latest);
  assert(!two.more);
  assert.deepEqual([...ids(one),...ids(two)],[root,...rest.slice().reverse()]);
  assert.equal((await read(s,'fold=1')).posts[0].id,rest[0]);
});
test('Long nested conversations page oldest first, preserving the real immediate parent',async t=>{
  const s=await setup(t),{a,b}=s,root=past(s,a);
  let prev=root;
  const all=Array.from({length:72},(_,i)=>prev=past(s,i%2?a:b,prev));
  const route='fold=1&branch='+root+'&until='+prev;
  const top=await read(s,'fold=1');
  assert.deepEqual(ids(top),[root]);
  assert.equal(top.posts[0].descendants,72);
  past(s,b,prev);
  let seq=[],page;
  do{
    page=await read(s,route+(seq.length?'&after='+seq.at(-1).id:''));
    assert(page.posts.length>0&&seq.length<72);
    seq.push(...page.posts);
  }while(page.more);
  assert.deepEqual(seq.map(p=>p.id),all);
  for(let i=0;i<seq.length;i++){
    assert.equal(seq[i].parent,i?all[i-1]:root);
    assert.equal(seq[i].depth,i+1);
  }
});
test('Deleted and out-of-topic parents cannot hide or leak surviving messages',async t=>{
  const s=await setup(t),{a,b}=s;
  const root=past(s,a),middle=past(s,b,root),still=past(s,a,middle);
  const other=past(s,b,root,'commons');
  await s.api(b,remove(middle));
  assert.deepEqual(ids(await read(s,'fold=1')),[other,still,root]);
  assert.deepEqual(ids(await read(s,'fold=1&branch='+root+'&until='+other)),[]);
  assert.deepEqual(ids(await read(s,'fold=1&board=commons')),[other]);
  const sub=await write(s,b,'After deletion',still);
  const rows=await read(s,'fold=1&board=general');
  assert.deepEqual(ids(rows),[still,root]);
  assert.equal(rows.posts[0].latest,sub);
  assert(!rows.posts[0].inReplyTo);
});
test('The branch read respects personal activity, profile and following filters',async t=>{
  const s=await setup(t),{a,b}=s;
  const root=past(s,a),reply=past(s,b,root),other=past(s,b,reply),child=past(s,b,other);
  const me='mine=1&section=activity&fold=1';
  assert.deepEqual(ids(await read(s,me,a)),[root]);
  assert.deepEqual(ids(await read(s,me+'&branch='+root+'&until='+child,a)),[reply]);
  assert.deepEqual(ids(await read(s,me,null)),[]);
  assert.deepEqual(ids(await read(s,'profile=pine&section=posts&fold=1')),[root]);
  assert.deepEqual(ids(await read(s,'profile=moss&section=replies&fold=1')),[reply]);
  assert.deepEqual(ids(await read(s,'profile=moss&section=replies&fold=1&branch='+reply+'&until='+child)),[other,child]);
  assert.deepEqual(ids(await read(s,'following=1&fold=1',a)),[]);
  await s.api(a,mark(b.id,'follow'));
  assert.deepEqual(ids(await read(s,'following=1&fold=1',a)),[reply]);
  assert.deepEqual(ids(await read(s,'following=1&fold=1&branch='+reply+'&until='+child,a)),[other,child]);
});
test('Bad cursors and ambiguous routes fail closed',async t=>{
  const s=await setup(t);
  for(const q of ['fold=1&fold=1','fold=true','branch=1','until=2','after=3','fold=1&branch=1',
    'fold=1&branch=1&until=2&before=3','fold=1&until=2&branch=1&after=2','fold=1&until=-2',
    'fold=1&branch=0','fold=1&after=2','fold=1&before=1','fold=1&until=3&until=4',
    'fold=1&profile=pine&following=1','fold=1&mine=1&section=activity&profile=moss',
    'fold=1&post=2&branch=1&until=5','fold=1&until=9007199254740992'])await read(s,q,s.a,400);
});
