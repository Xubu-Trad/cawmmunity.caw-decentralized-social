// Node 24 · only synthetic Journal profiles in a temporary SQLite database.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {lanternDesk} from './server.mjs';
import {source,worker} from './integrate.mjs';

const prior=process.env.CAW_FIRST_LIGHT;
const fixture=path=>readFileSync(join(prior,path),'utf8').replaceAll('\r\n','\n');
function use(){
  const sql=new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  sql.exec(fixture('drizzle/0000_flock.sql'));
  sql.exec(fixture('drizzle/0001_note_photos.sql'));
  const init=sql.prepare(`INSERT INTO hunters(name,principal,about) VALUES(?,?,?)`);
  for(let i=1;i<=5;i++)init.run('guest'+i,'demo'+i,'');
  sql.exec("INSERT INTO notes(author,body,board,parent,stamp,request) VALUES (1,'preserved','general',null,123,'xyz')");
  sql.exec(source('0002_lantern_tables.sql'));
  const db={
    prepare(q){
      return {bind(...args){const stmt=sql.prepare(q);
        return {first:async()=>stmt.get(...args),run:async()=>({meta:stmt.run(...args)}),all:async()=>({results:stmt.all(...args)})}
      }};
    },
    batch:async items=>{sql.exec('BEGIN');try{const result=await Promise.all(items.map(s=>s.run()));sql.exec('COMMIT');return result}
      catch(e){sql.exec('ROLLBACK');throw e}}
  };
  const ask=(id,data,now=1000000,principal='demo'+id)=>lanternDesk({viewer:id,principal,
    first:(t,...a)=>db.prepare(t).bind(...a).first(),run:(t,...a)=>db.prepare(t).bind(...a).run(),
    fail:(msg,status)=>({error:msg,status}),reply:v=>v},{action:'lantern',...data},now);
  const post=(id,move,table,other={},time)=>ask(id,{move,code:table.code,...(['speak','signal'].includes(move)?{cursor:table.cursor}:{serial:table.serial}),...other},time);
  const read=async(id,time)=>(await ask(id,{move:'read'},time)).table;
  return {db,sql,ask,post,read};
}
test('two invite seats, return, no spectator, no profile leakage or repeated moves',async()=>{
  const {sql,ask,post,read}=use();
  const {table:first}=await ask(1,{move:'create'});
  assert.equal(first.game,null);
  assert.equal((await ask(1,{move:'create'})).table.code,first.code);
  assert.equal((await ask(2,{move:'join',code:first.code.toLowerCase().replace(/^./,'i')})).status,400);
  const {table:b}=await ask(2,{move:'join',code:first.code}),a=await read(1);
  assert.equal(a.seat,0);assert.equal(b.seat,1);
  assert.equal(await read(3),null);
  assert.equal((await ask(3,{move:'join',code:first.code})).status,409);
  const raw=sql.prepare('SELECT room FROM lantern_tables').get().room;
  for(const t of [a,b]){
    assert.deepEqual(t.game.cards[t.seat],JSON.parse(raw).game.hole[t.seat]);
    assert.equal(t.game.cards[1-t.seat],null);
    assert.deepEqual(t.game.board,[]);
    assert.doesNotMatch(JSON.stringify(t),/demo|guest|community|hole|principal|profile|follower|email/);
  }
  const id=a.game.turn+1,other=3-id;
  assert.equal((await post(other,'call',a)).status,409);
  assert.equal((await post(id,'raise',a,{to:1001})).status,409);
  assert.equal((await post(id,'raise',a,{to:45,amount:1})).status,400);
  const answers=await Promise.all([post(id,'raise',a,{to:60}),post(id,'fold',a)]);
  assert.equal(answers.filter(x=>x.status===409).length,1);
  assert.equal((await post(id,'raise',a,{to:60})).status,409);
  assert.equal((await post(3,'leave',a)).table,null);
  assert.equal((await read(1)).serial,a.serial+1);
  const fresh=await read(other);
  const after=fresh.game.result?fresh:(await post(other,'fold',fresh)).table;
  assert.equal(after.game.result.why,'fold');assert.equal(after.game.cards[1-after.seat],null);
  const waiting=(await post(1,'next',after)).table;
  assert.deepEqual(waiting.ready,[true,false]);assert.equal((await post(1,'next',waiting)).status,409);
  assert.equal((await post(2,'next',waiting)).table.game.hand,2);
  const goodbye=await post(2,'leave',await read(2));assert.equal(goodbye.table,null);
  assert.equal(await read(1),null);
  assert.equal(sql.prepare('SELECT body FROM notes').get().body,'preserved');sql.close();
});
test('anonymous match queue, fixed signals, time bounds and two players checking to showdown',async()=>{
  const {sql,ask,post,read}=use();
  const {table:hold}=await ask(1,{move:'find'});
  assert.ok(hold.listed);
  assert.equal((await ask(2,{move:'join',code:hold.code})).status,409);
  const {table:t}=await ask(2,{move:'find'});
  assert.equal(t.code,hold.code);assert.ok(!t.listed);
  assert.equal((await post(1,'signal',t,{signal:'text'})).status,400);
  let s=(await post(1,'signal',t,{signal:'wave'})).table;
  assert.deepEqual((await read(2)).messages,[{seat:0,signal:'wave',id:1,remaining:180000}]);
  assert.equal((await post(1,'signal',s,{signal:'wave'})).status,409);
  assert.deepEqual((await read(2,1180000)).messages,[]);
  for(let k=0;k<8&&!s.game.result;k++){
    const id=s.game.turn+1,actor=await read(id);
    s=(await post(id,actor.game.legal.call?'call':'check',s)).table;
  }
  assert.equal(s.game.result.why,'show');assert.equal(s.game.board.length,5);
  assert.ok(s.game.cards.every(Boolean));
  assert.equal(await read(2,1900000),null);
  assert.equal(sql.prepare('SELECT count(*) n FROM lantern_tables').get().n,0);
  sql.close();
});
test('simultaneous joins, profile change, replay, and idle cleanup',async()=>{
  const {sql,ask,read}=use();
  const {table:t}=await ask(1,{move:'create'});
  const joins=await Promise.all([2,3].map(i=>ask(i,{move:'join',code:t.code})));
  assert.equal(joins.filter(v=>v.table).length,1);
  assert.equal((await ask(1,{move:'read'},1000000,'demo3')).table,null);
  assert.equal((await ask(1,{move:'check',code:t.code,serial:1})).status,409);
  assert.equal((await ask(4,{move:'create',as:1})).status,400);
  await ask(4,{move:'create'},2000000);
  assert.equal(await read(1,2000000),null);
  sql.close();
});
test('real Journal request envelope, independent accounts, erase stays atomic and local to the profile',async()=>{
  const {db,sql}=use();
  const moduleSource=worker(fixture('flock-api.mjs'));
  const {flockAPI}=await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'));
  const endpoint='https://cawmmunity.tech/api/flock';
  async function as(name){
    const headers={'X-CAW-View':'enter','X-CAW-Page':'16','X-CAW-Request':crypto.randomUUID(),
      'oai-authenticated-user-id':name,'Sec-Fetch-Site':'same-origin',Origin:'https://cawmmunity.tech'};
    const auth=await flockAPI(new Request(endpoint+'?presence=1',{headers}),db);
    headers['X-CAW-Context']=auth.headers.get('X-CAW-Context');
    headers['X-CAW-View']='0';headers['content-type']='application/json';
    const send=async(data,patch={})=>flockAPI(new Request(endpoint,{headers:{...headers,'X-CAW-Request':crypto.randomUUID(),...patch},method:'POST',body:JSON.stringify(data)}),db);
    const r=await send({action:'profile',name,about:'',portrait:null});
    assert.equal(r.status,200);
    const id=(await r.json()).viewer;headers['X-CAW-View']=String(id);
    return {id,send};
  }
  const a=await as('ember1'),b=await as('ember2');
  const create={action:'lantern',move:'create'};
  for(const patch of [{'X-CAW-View':'public'},{'X-CAW-View':String(b.id)},{'X-CAW-Context':'bad'},
    {Origin:'https://other.invalid'},{'Sec-Fetch-Site':'cross-site'},{'oai-authenticated-user-id':'ember2'},{'oai-authenticated-user-id':''}]){
    assert.ok((await a.send(create,patch)).status>=400);
  }
  assert.equal(sql.prepare('SELECT count(*) n FROM lantern_tables').get().n,0);
  const live=await a.send(create);
  assert.match(live.headers.get('Cache-Control'),/private, no-store/);
  const {table}=await live.json();
  assert.ok((await (await b.send({action:'lantern',move:'join',code:table.code})).json()).table.game);
  assert.equal((await b.send({action:'erase',id:b.id,confirm:'wrong'})).status,409);
  assert.equal(sql.prepare('SELECT count(*) n FROM lantern_tables').get().n,1);
  assert.equal((await b.send({action:'erase',id:b.id,confirm:'ember2'})).status,200);
  assert.equal(sql.prepare('SELECT count(*) n FROM lantern_tables').get().n,0);
  assert.equal(sql.prepare('SELECT body FROM notes').get().body,'preserved');
  sql.close();
});

test('short table chat is seat-only, rate-limited, ephemeral and cannot block or repeat a turn',async()=>{
  const {sql,post,ask,read}=use();
  const a=(await ask(1,{move:'find'})).table;
  const b=(await ask(2,{move:'find'})).table;
  for(const text of ['','  ','<img src=x>','\u202eabc','x'.repeat(141),'\ud800','\u200f \u200b',{},3]){
    assert.equal((await post(1,'speak',b,{text})).status,400);
  }
  const now=1000000,text='いい勝負でした 🃏';
  const one=(await post(1,'speak',b,{text},now)).table;
  assert.equal(one.serial,b.serial);assert.equal(one.cursor,1);
  assert.equal((await post(1,'speak',b,{text},now+3000)).status,409);
  assert.equal((await post(1,'speak',one,{text},now+1000)).status,409);
  const visitor=await post(3,'speak',one,{text});
  assert.equal(visitor.table,null);
  assert.deepEqual((await read(2)).messages,[{id:1,seat:0,text,remaining:180000}]);
  const played=(await post(b.game.turn+1,'call',b)).table;
  assert.equal(played.serial,b.serial+1);assert.equal(played.cursor,1);
  for(let i=1;i<=10;i++){
    const n=now+3000*i;
    const next=await post(2,'speak',await read(2,n),{text:'post '+i},n);
    assert.equal(next.table.serial,played.serial);assert.equal(next.table.messages.length,Math.min(8,i+1));
  }
  assert.equal((await read(1,now+40000)).messages[0].text,'post 3');
  assert.equal((await read(1,now+210000)).messages.length,0);
  assert.equal(sql.prepare('SELECT messages FROM lantern_tables').get().messages,'[]');
  assert.equal((await post(1,'leave',played,{},now+210000)).table,null);
  assert.equal(sql.prepare('SELECT count(*) n FROM lantern_tables').get().n,0);
  assert.equal(sql.prepare('SELECT count(*) n FROM notes').get().n,1);
  sql.close();
});

test('sending chat never renews a table, survives a racing turn, and cannot address a different session',async()=>{
  const {sql,ask,post,read}=use();
  const a=(await ask(1,{move:'create'})).table;
  assert.equal((await post(1,'speak',a,{text:'early'})).status,409);
  const b=(await ask(2,{move:'join',code:a.code})).table;
  const other=(await ask(3,{move:'create'})).table;
  assert.equal((await post(3,'speak',b,{text:'other'})).status,409);
  const [turn,word]=await Promise.all([post(b.game.turn+1,'call',b),post(2,'speak',b,{text:'سلام'})]);
  assert.ok(turn.table&&word.table);
  const latest=await read(1);
  assert.equal(latest.serial,b.serial+1);assert.equal(latest.messages[0].text,'سلام');
  assert.equal((await read(3)).messages.length,0);
  const spoken=await post(2,'speak',latest,{text:'ok'},1899000);
  assert.equal(spoken.table.remaining,1000);
  assert.equal(await read(1,1900000),null);
  assert.equal((await post(3,'speak',other,{text:'wrong'},1900000)).table,null);
  assert.equal((await read(2,1900000)),null);
  sql.close();
});
