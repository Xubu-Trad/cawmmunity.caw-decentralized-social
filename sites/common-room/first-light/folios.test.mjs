// Built Worker only. No public writes, real users, credentials, or sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,picture,audio,post,mark,remove,erase} from './journal-lab.mjs';
import {quotedLine,originalWords,readingCopy,showOrigins,cite} from './folios.mjs';

const guest={'X-CAW-View':'public','X-CAW-Request':randomUUID()};
const get=(trial,id)=>trial.api(null,null,200,'/api/flock?post='+id,guest).then(r=>r.focus);
async function send(trial,who,...args){
  const data=post(...args);
  await trial.api(who,data);
  return trial.id(data.ticket);
}
const ref=(account,id)=>'> @'+account.name+' · #journal/post/'+id;

test('Mine shows the profile, its writing and its reCAWs in one read. Guest views stay empty.',async t=>{
  const v=await setup(t);
  const {api,a,b}=v;
  const first=await send(v,a,'first');
  const second=await send(v,b,'second');
  const third=await send(v,a,'another post');
  await api(b,mark(first,'recaw'));
  await api(a,mark(second,'recaw'));
  const mine=await api(b,null,200,'/api/flock?mine=1');
  assert.equal(mine.me.id,b.id);
  assert.equal(mine.author.id,b.id);
  assert.deepEqual(mine.posts.map(p=>[p.id,p.author,p.resharedBy,p.shared]),[
    [second,b.id,undefined,0],[first,a.id,b.id,1]
  ]);
  for(const who of [null,a,b]){
    const view=await api(who,null,200,'/api/flock?profile=moss',who?{}:guest);
    assert.equal(view.author.name,b.name);
    assert.deepEqual(view.posts.map(p=>[p.id,p.name,p.resharedBy]),[[second,b.name,undefined],[first,a.name,b.id]]);
    assert.equal(view.posts[1].shared,who===b?1:0);
  }
  assert(!mine.posts.some(p=>p.id===third));
  const blank=await api(null,null,200,'/api/flock?mine=1',guest);
  assert.deepEqual(blank,{signedIn:false,me:null,author:null,focus:null,posts:[],more:false});
  const newcomer=await api({name:'firstlook'},null,200,'/api/flock?mine=1');
  assert.equal(newcomer.signedIn,true);
  assert.equal(newcomer.author,null);
  assert.equal(newcomer.me,null);
  assert.deepEqual(newcomer.posts,[]);
  const otherTab=await api(null,null,200,'/api/flock?mine=1',{...guest,'oai-authenticated-user-id':'invented-'+a.name});
  assert.deepEqual(otherTab,blank);
});

test('A Like alone cannot confer credit. Reversing a reCAW removes the row without touching the original.',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const id=await send(v,a,'unchanged');
  const read=()=>api(b,null,200,'/api/flock?mine=1');
  await api(b,mark(id));
  assert.deepEqual((await read()).posts,[]);
  await api(b,mark(id,'recaw'));
  assert.equal((await read()).posts[0].resharedBy,b.id);
  assert(!('resharedBy' in await get(v,id)));
  await api(b,mark(id,'recaw',false));
  assert.deepEqual((await read()).posts,[]);
  const kept=await get(v,id);
  assert.deepEqual([kept.author,kept.likes,kept.shares,kept.body],[a.id,1,0,'unchanged']);
});
test('The second page uses the selected profile and excludes unrelated board rows',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const id=await send(v,a,'the oldest');
  await api(b,mark(id,'recaw'));
  await send(v,a,'never shared');
  // Existing public limits still apply. Seed old records directly in
  // the test-only database instead of attempting 25 simultaneous publishes.
  for(let n=0;n<25;n++)
    v.run('INSERT INTO notes(author,body,board,stamp,request) VALUES(?,?,?,?,?)',b.id,'page '+n,'general',100+n,randomUUID());
  const page=await api(b,null,200,'/api/flock?mine=1');
  assert(page.more);
  assert.equal(page.posts.length,25);
  const last=await api(b,null,200,'/api/flock?mine=1&before='+page.posts.at(-1).id);
  assert(!last.more);
  assert.deepEqual(last.posts.map(p=>[p.id,p.resharedBy]),[[id,b.id]]);
  for (const bad of ['mine=0','mine=1&board=general','mine=1&post=1','mine=1&profile=pine','mine=1&mine=1','mine=1&before=4&before=1','mine=1&following=1'])
    await api(b,null,400,'/api/flock?'+bad);
  await api({...a,id:b.id},null,409,'/api/flock?mine=1');
  await api({...a,ctx:b.ctx},null,409,'/api/flock?mine=1');
});
test('Only the cited author and direct source can supply a photo or words. Removed photos disappear.',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const old=await send(v,a,'The old line');
  const inner=ref(a,old)+'\n> The old line\n\nMy new words\nSecond sentence';
  const middle=await send(v,b,inner,[picture]);
  const body=ref(b,middle)+'\n\nThis is my reply';
  const id=await send(v,a,body);
  const row=await get(v,id);
  assert.equal(row.body,body);
  assert.deepEqual(row.origins,[{line:0,id:middle,name:b.name,words:'My new words Second sentence',photo:{slot:0,alt:picture.alt}}]);
  assert(!JSON.stringify(row.origins).includes('old line'));
  assert(!JSON.stringify(row.origins).includes(picture.data));
  const r=await v.call(null,null,'/api/photo/'+middle+'/0');
  assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/jpeg');
  const mismatch=await send(v,a,ref(a,middle));
  assert.equal((await get(v,mismatch)).origins,undefined);
  const elsewhere=await send(v,a,ref(b,middle),[],null,'workshop');
  assert.equal((await get(v,elsewhere)).origins,undefined);
  const absent=await send(v,b,ref(a,99999));
  assert.equal((await get(v,absent)).origins,undefined);
  await api(b,remove(middle));
  assert.equal((await get(v,id)).origins,undefined);
  assert.equal((await get(v,id)).body,body);
  assert.equal((await v.call(null,null,'/api/photo/'+middle+'/0')).status,404);
});

test('A nested old quote is displayed once and a new written quote is kept. Do not follow inner references.',async t=>{
  const v=await setup(t),{a,b,api}=v;
  const first=await send(v,a,'From the watch');
  const nested=(ref(a,first)+'\n> From the watch\n\n').repeat(4).trim();
  const second=await send(v,b,nested,[picture]);
  const literal='> @account · #journal/post/7\n> old_handle with two__ underscores';
  assert.equal(readingCopy(literal),'> @account · #journal/post/7 old_handle with two__ underscores');
  assert.equal(readingCopy('See https://example.test'),'> See https://example.test/');
  assert.equal(readingCopy('> **Hello** _world_'),'> Hello world');
  const saved=readingCopy(nested);
  assert(saved.endsWith('…'));
  const line=ref(b,second);
  const body='My opening\n'+line+'\n'+saved+'\n\nMy reply';
  const last=await send(v,a,body,[],second);
  const page=await api(null,null,200,'/api/flock?post='+second,guest);
  assert.equal(page.posts[0].id,last);
  assert.equal(page.posts[0].body,body);
  assert.deepEqual(page.posts[0].origins,[{line:1,id:second,name:b.name,legacy:true,words:'',photo:{slot:0,alt:picture.alt}}]);
  const modified=await send(v,a,line+'\n> an entirely different line');
  assert.equal((await get(v,modified)).origins[0].legacy,undefined);
  await api(b,erase(b));
  assert.equal((await get(v,last)).origins,undefined);
});

test('Old JPEG slots retain their index. No clips are put in a quotation or played.',async t=>{
  const v=await setup(t),{a,b}=v;
  const src=await send(v,a,'Music and image',[audio,picture]);
  const clip=await send(v,a,'Only sound',[audio]);
  const multi=await send(v,b,ref(a,src)+'\n'+ref(a,clip));
  const entries=(await get(v,multi)).origins;
  assert.deepEqual(entries[0].photo,{slot:1,alt:picture.alt});
  assert.equal(entries[1].photo,undefined);
  v.run('UPDATE notes SET photos=?,photo_labels=? WHERE id=?',JSON.stringify([picture.data]),JSON.stringify(['old caption']),src);
  assert.deepEqual((await get(v,multi)).origins[0].photo,{slot:0,alt:'old caption'});
  v.run('UPDATE notes SET photo_labels=? WHERE id=?','bad',src);
  assert.equal((await get(v,multi)).origins[0].photo,undefined);
});
test('Plain text cannot choose an external thumbnail. Bound each page to one batched, non-recursive read.',async()=>{
  for(const s of ['> @example · #journal/post/0','> @example · #journal/post/1?x',' > @example · #journal/post/1',
    '> @example · #journal/post/01','> @a · #journal/post/2','> @hello · #journal/post/9999999999999999',
    '> @hi · #journal/post/1 <img>','> @aa · https://example.test/#journal/post/1'])
    assert.equal(quotedLine(s),null,s);
  assert.equal(originalWords('> @name · #journal/post/8\n> copied\n\n**Hello** https://example.test\n> More'),'Hello');
  const calls=[];
  const sql=(q,...values)=>{
    assert.equal(q.includes('example'),false);
    assert.equal(q.split('?').length-1,values.length);
    calls.push(values);
    return {all:async()=>({results:[]})};
  };
  const rows=Array.from({length:26},(_,i)=>({id:300+i,body:[1,2,3,4].map(n=>ref({name:'example'},n+4*i)).join('\n')}));
  await showOrigins(rows,sql);
  assert.equal(calls.length,1);
  assert.equal(calls[0].length,78);
  await showOrigins([{id:99,body:'no references'}],sql);
  assert.equal(calls.length,1);
});
test('New quotes preserve a draft, refer to the first writer, and never copy translated or nested material',()=>{
  let signaled=0;
  const input={value:'Draft',setRangeText(s,a,b){
    assert.equal(a,this.value.length);assert.equal(a,b);this.value+=s;
  },dispatchEvent(e){assert.equal(e.type,'input');signaled++},focus(){}};
  const row={dataset:{note:'73'},querySelector(s){assert.equal(s,'.by a bdi');return {textContent:'@nightbird'}}};
  cite(input,row);
  assert.equal(input.value,'Draft\n> @nightbird · #journal/post/73\n');
  row.dataset.note='0123';cite(input,row);
  assert.equal(signaled,1);
});

test('Absent optional lookup leaves the original, while a missing photo does not grant another source',async()=>{
  const original={id:7,name:'pine',board:'general',body:'> @moss · #journal/post/5\n\nreader comment'};
  const row={...original};
  await showOrigins([row],()=>({async all(){throw Error('unavailable')}}));
  assert.deepEqual(row,original);
  const fallback={id:5,name:'moss',board:'general',body:'My lantern',photo_labels:'[]'};
  await showOrigins([row],()=>({async all(){return {results:[fallback]}}}));
  assert.deepEqual(row.origins,[{id:5,line:0,name:'moss',words:'My lantern'}]);
});

test('a line break keeps the second thought, clipping is explicit and nested cards stay out',()=>{
  assert.equal(originalWords('一行目\n\n 二行目\n三行目'),'一行目 二行目 三行目');
  assert.equal(originalWords('A\n> @moss · #journal/post/1\n> private words in an old quote\nB'),'A B');
  assert.equal(originalWords('一'.repeat(142)),'一'.repeat(142));
  assert.equal(originalWords('一'.repeat(143)),'一'.repeat(141)+'…');
  assert.equal(originalWords('砂'.repeat(140)+'🦅\u200d🔥が飛ぶ'),'砂'.repeat(140)+'…');
  assert.equal(originalWords('> no prose\nhttps://example.test/link\nipfs://test'),'');
});
test('a visible reply names the actual parent, keeps the author and drops context after removal',async t=>{
  const lab=await setup(t);
  const {api,a,b}=lab;
  const base=await send(lab,a,'Lanterns\nby the water',[picture]);
  const next=await send(lab,b,'ありがとう\n明日も来ます',[],base);
  for(const header of [guest,{'X-CAW-View':'public','X-CAW-Request':randomUUID()}]){
    const page=await api(null,null,200,'/api/flock?post='+next,header);
    assert.equal(page.focus.name,b.name);
    assert.deepEqual(page.focus.inReplyTo,{id:base,name:a.name,words:'Lanterns by the water',photo:{slot:0,alt:picture.alt}});
    assert.equal(page.focus.parent,base);
    assert.equal(page.focus.body,'ありがとう\n明日も来ます');
  }
  const mine=await api(b,null,200,'/api/flock?mine=1');
  assert.equal(mine.posts.find(p=>p.id===next).inReplyTo.name,a.name);
  const regular=await api(null,null,200,'/api/flock?post='+next);
  assert.equal(regular.focus.inReplyTo,undefined);
  const older=await api(null,null,200,'/api/flock?post='+base,guest);
  assert.equal(older.posts.find(p=>p.id===next).inReplyTo.id,base);
  await api(a,remove(base));
  const kept=await get(lab,next);
  assert.equal(kept.parent,base);
  assert.equal(kept.inReplyTo,undefined);
  assert.equal(kept.body,'ありがとう\n明日も来ます');
  assert(!JSON.stringify(kept).includes('by the water'));
});
test('same-board parents only, no inference from mentions or text if provenance is missing',async()=>{
  const entries=[
    {id:105,parent:1,board:'messages',body:'@other'},
    {id:106,parent:2,board:'messages',body:''},
    {id:107,parent:3,board:'messages',body:'ok'},
    {id:108,parent:4,board:'messages',body:'ok'},
    {id:109,parent:5,board:'messages',body:'ok'},
    {id:110,parent:110,board:'messages',body:'ok'},
    {id:111,parent:112,board:'messages',body:'ok'},
    {id:112,parent:1,removed:true,board:'messages',body:'ok'}
  ];
  const source={name:'verified',board:'messages',body:'author text',photo_labels:'[]'};
  const results=[{...source,id:1},{...source,id:2},{...source,id:3,removed:true},
    {...source,id:4,board:'workshop'},{...source,id:5,name:'<img>'}];
  await showOrigins(entries,(q,...ids)=>{
    assert(q.includes('n.removed=0'));
    assert.deepEqual(ids,[1,2,3,4,5]);
    return {all:async()=>({results})};
  });
  assert.deepEqual(entries.map(p=>p.inReplyTo?.name||''),['verified','verified','','','','','','']);
  assert(!JSON.stringify(entries).includes('<img>'));
  assert.equal(entries[1].inReplyTo.photo,undefined);
});
test('full page of replies and quotes stays bounded and repeated parents share a read',async()=>{
  const rows=Array.from({length:26},(_,i)=>({id:301+i,parent:201+i,board:'general',
    body:[1,2,3].map(n=>ref({name:'pupil'},n+3*i)).join('\n')}));
  const calls=[];
  const sql=(_, ...ids)=>{
    calls.push(ids.length);
    return {all:async()=>({results:ids.map(id=>({id,board:'general',body:'text',name:'pupil',photo_labels:'[]'}))})};
  };
  await showOrigins(rows,sql);
  assert.deepEqual(calls,[78,26]);
  for(const r of rows){
    assert.equal(r.inReplyTo.id,r.parent);
    assert.equal(r.origins.length,3);
  }
  const shared=rows.map((r,i)=>({id:r.id,body:'hello '+i,parent:1,board:'general'}));
  await showOrigins(shared,sql);
  assert.deepEqual(calls,[78,26,1]);
  const missing=[{id:23,parent:1,body:'hello',board:'general'}];
  await showOrigins(missing,()=>({all:async()=>{throw Error('offline')}}));
  assert.equal(missing[0].inReplyTo,undefined);
  assert.equal(missing[0].parent,1);
});
