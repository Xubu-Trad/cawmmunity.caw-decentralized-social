// Only the bundled worker, fictional accounts and in-memory SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,post,mark,remove} from './journal-lab.mjs';
import {catalog} from './local-reader/assemble.mjs';
import {inventory} from './local-reader/library.mjs';
import {permitted} from './streams.mjs';

const guest=()=>({'X-CAW-View':'public','X-CAW-Request':randomUUID()});
const read=(v,user,params,status=200)=>v.api(user,null,status,'/api/flock?'+params,user?{}:guest());
const ids=r=>r.posts.map(p=>p.id);
async function send(v,user,text,parent=null,board='general'){
  const data=post(text,[],parent,board);
  await v.api(user,data);
  return v.id(data.ticket);
}

test('Latest includes every topic and reply. A board still sees only its own posts.',async t=>{
  const v=await setup(t),{a,b}=v;
  const topic=await send(v,a,'An open discussion',null,'workshop');
  const other=await send(v,b,'Another place',null,'commons');
  const question=await send(v,b,'質問があります。',topic,'workshop');
  const reply=await send(v,a,'Go ahead',question,'workshop');
  const page=await read(v,null,'');
  assert.deepEqual(ids(page),[reply,question,other,topic]);
  assert.deepEqual(page.posts.map(p=>p.board),['workshop','workshop','commons','workshop']);
  assert.deepEqual(page.posts.slice(0,2).map(p=>p.inReplyTo.id),[question,topic]);
  assert.equal(page.posts.some(p=>'replyToViewer' in p),false);
  assert.deepEqual(ids(await read(v,null,'board=commons')),[other]);
  assert.deepEqual(ids(await read(v,null,'board=workshop')),[reply,question,topic]);
  assert.deepEqual(ids(await read(v,null,'threads=1')),[question,topic]);
});

test('Personal activity deduplicates authors, replies to the writer and private reaction state',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const own=await send(v,a,'Here is my question');
  const response=await send(v,b,'I have an answer',own);
  const other=await send(v,b,'Elsewhere',null,'archive');
  const unrelated=await send(v,b,'An unrelated topic',null,'workshop');
  const readMine=()=>read(v,a,'mine=1&section=activity');
  await api(a,mark(other));
  await api(a,mark(response));
  await api(a,mark(response,'recaw'));
  const page=await readMine();
  assert.ok(permitted(page,'activity'));
  assert.deepEqual(ids(page),[other,response,own]);
  assert.equal(page.posts[0].liked,1);
  assert.equal(page.posts[0].replyToViewer,0);
  assert.equal(page.posts[1].replyToViewer,1);
  assert.equal(page.posts[1].shared,1);
  assert.ok(!page.posts.some(p=>p.resharedBy));
  assert.deepEqual(ids(await read(v,b,'mine=1&section=activity')),[unrelated,other,response]);
  await api(a,mark(other,'like',false));
  await api(a,mark(response,'like',false));
  await api(a,mark(response,'recaw',false));
  assert.deepEqual(ids(await readMine()),[response,own]);
  await api(a,remove(own));
  assert.deepEqual(ids(await readMine()),[]);
  assert.equal((await read(v,null,'board=general')).posts[0].inReplyTo,undefined);
});

test('Guest and wrong-account boundaries do not use a public name as an activity key',async t=>{
  const v=await setup(t),{a,b}=v;
  await send(v,a,'a public line');
  for(const q of ['profile=pine&section=activity','section=activity','section=posts','mine=1&profile=moss&section=posts',
    'section=replies&section=posts&mine=1','section=&mine=1','mine=1&section=activity&following=1',
    'mine=1&section=activity&board=general','profile=moss&section=reposts&post=1','mine=1&section=wrong'])
    await read(v,a,q,400);
  const path='/api/flock?mine=1&section=activity';
  const page=await v.api(null,null,200,path,{...guest(),'oai-authenticated-user-id':'invented-'+a.name});
  assert.equal(page.me,null);assert.equal(page.author,null);assert.deepEqual(ids(page),[]);
  assert.equal(page.more,false);
  assert(permitted(page,'activity'));
  await v.api({...a,id:b.id},null,409,path);
  await v.api({...b,ctx:a.ctx},null,409,path);
});

test('Author-only posts, replies and attributed reCAWs stay separate on guest and member pages',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const first=await send(v,b,'It is late');
  const root=await send(v,a,'I hear an owl');
  const reply=await send(v,a,'Yes',first);
  await api(a,mark(first,'recaw'));
  const original=await read(v,a,'mine=1');
  assert.deepEqual(ids(original),[reply,root,first]);
  assert.equal(permitted(original,'posts'),false);
  for (const [section,want] of [['posts',root],['replies',reply],['reposts',first]]){
    for(const reader of [null,b,a]){
      const page=await read(v,reader,(reader===a?'mine=1':'profile=pine')+'&section='+section);
      assert.deepEqual(ids(page),[want]);
      assert.ok(permitted(page,section));
      if(section==='reposts'){
        assert.equal(page.posts[0].author,b.id);assert.equal(page.posts[0].resharedBy,a.id);
      }
      assert.equal(permitted({...page,posts:[{...page.posts[0],removed:1}]},section),false);
      assert.equal(permitted({...page,section:'other'},section),false);
    }
  }
  assert.deepEqual(ids(await read(v,null,'profile=unknown&section=replies')),[]);
  await api(a,mark(first,'recaw',false));
  assert.deepEqual(ids(await read(v,null,'profile=pine&section=reposts')),[]);
});

test('Filter before pagination, preserve order, reject a page for the wrong membership',async t=>{
  const v=await setup(t),{a,b}=v;
  const idsWritten=[];
  for(let i=0;i<54;i++){
    for(const actor of [a,b]){
      const row=v.run('INSERT INTO notes(author,body,stamp,board,request) VALUES(?,?,?,?,?)',
        actor.id,'Recent '+i,1700000000000+i,'feed',randomUUID());
      if(actor===a)idsWritten.unshift(row.lastInsertRowid);
    }
  }
  for(const scope of ['posts','activity']){
    const q='mine=1&section='+scope;
    let rows=[],page;
    do{
      page=await read(v,a,q+(rows.length?'&before='+rows.at(-1):''));
      assert.ok(permitted(page,scope));
      assert.equal(permitted({...page,posts:[{...page.posts[0],author:b.id}]},scope),false);
      rows.push(...ids(page));
    }while(page.more);
    assert.deepEqual(rows,idsWritten);
  }
});

test('Only the dedicated reader may compile WebAssembly. No remote scripts or cross-origin connections.',async t=>{
  const {call}=await setup(t);
  const page=await call(null,null,'/');
  const policy=page.headers.get('Content-Security-Policy');
  assert.ok(policy.includes("script-src 'self'"));
  assert.doesNotMatch(policy,/unsafe-eval|unsafe-inline|mozilla\.net/);
  const r=await call(null,null,'/local-reader.js');
  assert.equal(r.status,200);
  assert.match(r.headers.get('Content-Type'),/^text\/javascript/);
  assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
  assert.equal(r.headers.get('Content-Security-Policy'),"default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  assert.equal(r.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
  assert.equal(r.headers.get('Cache-Control'),'no-store');
});

test('Language downloads accept only the fixed catalog and leak no site headers, body or credentials',async t=>{
  const {call,a}=await setup(t);
  const token={'X-CAW-Request':'language-file-v1'};
  const [file,n,h]=catalog.engine;
  const url='/language-files/'+h;
  const calls=[];
  let stub=()=>new Response(new Uint8Array(n),{headers:{
    'Content-Type':'text/html','Set-Cookie':'nothing=1','X-External':'value'
  }});
  t.mock.method(globalThis,'fetch',async(...args)=>{calls.push(args);return stub()});
  for(const path of [url+'?x=1',url+'/',url+'.js','/language-files/'+'1'.repeat(64)]){
    assert.equal((await call(null,null,path,token)).status,404);
  }
  for(const headers of [{},{...token,Origin:'https://example.invalid'},{...token,'Sec-Fetch-Site':'cross-site'},
    {...token,Cookie:'fictional=1'},{...token,Authorization:'fictional'},{...token,Range:'bytes=0-5'}]){
    assert.equal((await call(null,null,url,headers)).status,404);
  }
  assert.equal((await call(a,{value:'example'},url,token)).status,405);
  assert.equal(calls.length,0);
  const r=await call(a,null,url,token);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('content-type'),'application/octet-stream');
  assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  assert.equal(r.headers.get('content-disposition'),'attachment');
  assert(!r.headers.has('set-cookie')&&!r.headers.has('x-external'));
  assert.equal((await r.arrayBuffer()).byteLength,n);
  assert.equal(calls.length,1);
  const [remote,options]=calls[0];
  assert.equal(remote,'https://firefox-settings-attachments.cdn.mozilla.net/'+file);
  assert.deepEqual(Object.keys(options).sort(),['method','redirect','signal']);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
  stub=()=>Response.redirect('https://example.invalid');
  assert.equal((await call(null,null,url,token)).status,502);
  for(const size of [n-1,n+1]){
    stub=()=>new Response(new Uint8Array(size));
    await assert.rejects((await call(null,null,url,token)).arrayBuffer(),/Language file unavailable/);
  }
});

test('Every pinned direction has bounded, paired files. No name, arbitrary URL or request input selects a host',()=>{
  const map=inventory(catalog);
  assert.equal(Object.keys(catalog.packs).length,115);
  for(const [k,[,files]] of Object.entries(catalog.packs)){
    assert.match(k,/^(en\/[a-zA-Z-]+|[a-zA-Z-]+\/en)$/);
    for(const [,id,size,pin,length,decoded] of files){
      assert.equal(map.get(pin)[1],size);
      assert.match(decoded,/^[a-f0-9]{64}$/);
      assert(length>0&&length<=64000000);
      assert.match(id,/^[a-f0-9-]+$/);
    }
  }
  assert.throws(()=>inventory({...catalog,engine:['https://example.invalid/test',1,'a'.repeat(64)]}));
});
