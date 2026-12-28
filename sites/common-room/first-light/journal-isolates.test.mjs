// #114 · competing Journal admissions on separate SQLite connections.
// All profiles, pictures and the database are local disposable examples.
// The shipped worker and its INSERT statement run without changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync,backup} from 'node:sqlite';
import {Worker,isMainThread,parentPort,workerData,threadId} from 'node:worker_threads';
import {basename,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {existsSync,lstatSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmdirSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {exampleBinding,exampleDB} from '../../night-watch/example-db.mjs';
import {budget,client,erase,mark,picture,post,remove,root,setup} from './journal-lab.mjs';

const pauseMs=30000;
const firstWrite={
  publish:'INSERT OR IGNORE INTO notes(',
  remove:'UPDATE notes SET body=',
  erase:'UPDATE hunters SET principal=',
  like:'INSERT OR IGNORE INTO marks SELECT',
  recaw:'INSERT OR IGNORE INTO marks SELECT'
};
const dbName='race.sqlite';
const base=realpathSync(tmpdir());
function connect(folder) {
  assert.equal(dirname(folder),base);
  assert.match(basename(folder),/^caw-journal-[a-zA-Z0-9]{6}$/);
  assert.equal(realpathSync(folder),folder);
  const path=join(folder,dbName);
  const stat=lstatSync(path);
  assert.ok(stat.isFile() && stat.nlink===1);
  const conn=new DatabaseSync(path);
  conn.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=15000;');
  return conn;
}

// Every isolate must reach the first write of its request before any
// connection can run it. No retry or lock around reads is added by the test.
async function compete({folder,action,member,gate,index,parties}) {
  const conn=connect(folder);
  try {
    const DB=exampleBinding(conn);
    const control=new Int32Array(gate);
    let arrived=0, started, ended;
    const binding={...DB,prepare(sql) {
      const statement=DB.prepare(sql);
      if (!sql.startsWith(firstWrite[action.action])) return statement;
      return {bind(...args) {
        const call=statement.bind(...args);
        return {...call,async run() {
          assert.equal(++arrived,1);
          const prior=Atomics.add(control,0,1);
          assert.ok(prior>=0 && prior<parties);
          if (prior===parties-1) {
            assert.equal(Atomics.compareExchange(control,1,0,1),0,'a writer left before admission');
            Atomics.notify(control,1);
          } else {
            assert.notEqual(Atomics.wait(control,1,0,pauseMs),'timed-out','missing writer at admission');
          }
          assert.equal(Atomics.load(control,1),1,'peer failed before the gate');
          started=process.hrtime.bigint();
          const result=await call.run();
          ended=process.hrtime.bigint();
          return result;
        }};
      }};
    }};
    const {call}=client(binding);
    // Obtain a separate fabricated visitor context for this isolate.
    const visitor={name:member.name};
    const hello=await call(visitor,null,'/api/flock?presence');
    assert.equal(hello.status,200);
    visitor.ctx=hello.headers.get('X-CAW-Context');
    visitor.id=(await hello.json()).viewer;
    assert.ok(visitor.ctx);
    assert.equal(visitor.id,member.id);
    const res=await call(visitor,action);
    assert.equal(arrived,1,'the request did not reach admission');
    assert.match(res.headers.get('Cache-Control'),/private, no-store/);
    assert.ok(firstWrite[action.action]);
    const json=await res.json();
    if (res.status===413) assert.equal(json.error,'Profile media budget exceeded.');
    if (res.status===200) assert.equal(json.ok,true);
    return {index,threadId,status:res.status,started,ended};
  } finally {conn.close();}
}

async function race(t,folder,requests) {
  const parties=requests.length;
  assert.ok(parties>=2 && parties<=6);
  const gate=new SharedArrayBuffer(2*Int32Array.BYTES_PER_ELEMENT);
  const control=new Int32Array(gate);
  const tasks=requests.map(([who,action],index)=>new Promise((resolve,reject)=>{
    const member={name:who.name,id:who.id};
    const actor=new Worker(new URL(import.meta.url),{workerData:{folder,action,member,gate,index,parties}});
    let result, failure;
    const stop=err=>{
      failure=err;
      Atomics.compareExchange(control,1,0,-1);
      Atomics.notify(control,1);
    };
    const timer=setTimeout(()=>{
      stop(Error('worker took too long'));
      void actor.terminate();
    },pauseMs*2);
    actor.once('message',x=>{result=x;});
    actor.once('error',stop);
    actor.once('exit',code=>{
      clearTimeout(timer);
      if (failure || code!==0 || !result) reject(failure||Error('incomplete worker'));
      else resolve(result);
    });
  }));
  const result=await Promise.allSettled(tasks);
  for(const r of result) if(r.status==='rejected')throw r.reason;
  const rows=result.map(r=>r.value);
  assert.deepEqual(rows.map(r=>r.index),requests.map((_,i)=>i));
  assert.equal(new Set(rows.map(r=>r.threadId)).size,parties);
  assert.equal(Atomics.load(control,0),parties);
  assert.equal(Atomics.load(control,1),1);
  assert.ok(rows.every(r=>r.ended>=r.started));
  // Overlap describes measured call intervals only. SQLite still serializes writes.
  let overlap=0;
  for(const x of rows)for(const y of rows)if(x.index<y.index && x.started<y.ended && y.started<x.ended)overlap++;
  const statuses=rows.map(r=>r.status);
  if(parties===2)t.diagnostic('two connections at first write · '+statuses.join('/')+
    ' · overlapping run calls '+(overlap>0));
  else t.diagnostic(parties+' connections at first write · '+statuses.join('/')+
    ' · interval pairs overlapping '+overlap+'/'+(parties*(parties-1)/2));
  return statuses;
}

async function example(t,mode) {
  const folder=mkdtempSync(join(base,'caw-journal-'));
  const start=lstatSync(folder);
  let conn;
  t.after(()=>{
    if(conn?.isOpen)conn.close();
    const end=lstatSync(folder);
    assert.ok(end.isDirectory() && start.ino===end.ino && start.dev===end.dev);
    // Only the known files created here. Unknown entries stop cleanup.
    const allowed=new Set([dbName,dbName+'-shm',dbName+'-wal',dbName+'-journal']);
    const files=readdirSync(folder);
    assert.ok(files.every(f=>allowed.has(f) && lstatSync(join(folder,f)).isFile()));
    for(const f of files) unlinkSync(join(folder,f));
    rmdirSync(folder);
  });
  const original=exampleDB(root);
  try {
    assert.ok(!existsSync(join(folder,dbName)));
    await backup(original.conn,join(folder,dbName));
  } finally {original.conn.close();}
  conn=connect(folder);
  assert.ok(['wal','delete'].includes(mode));
  assert.equal(conn.prepare('PRAGMA journal_mode='+mode).get().journal_mode,mode);
  const lab=await setup(t,{conn,DB:exampleBinding(conn)});
  const {api,a,charged,prefill,get}=lab;
  await api(a,post('price one image',[picture]));
  const cost=charged(a.id);
  assert.ok(cost>0);
  prefill(a.id,budget-2*cost);
  assert.equal(charged(a.id),budget-cost);
  const row=ticket=>get('SELECT board,parent,author,removed,body FROM notes WHERE request=?',ticket);
  const copies=ticket=>get('SELECT count(*) n FROM notes WHERE request=?',ticket).n;
  return {...lab,cost,row,copies,check:()=>{
    assert.equal(get('PRAGMA integrity_check').integrity_check,'ok');
    assert.equal(get('PRAGMA foreign_key_check'),undefined);
  },runPair:requests=>{assert.equal(requests.length,2);return race(t,folder,requests);},
    runGroup:requests=>race(t,folder,requests)};
}

if(!isMainThread){
  parentPort.postMessage(await compete(workerData));
} else {
  const workerFile=join(root,'dist/server/index.js');
  console.log('Offline Journal worker SHA-256',createHash('sha256').update(readFileSync(workerFile)).digest('hex'));
  for(const mode of ['wal','delete']){
    test(mode+' · two boards compete for the final image, free space and retry',async t=>{
      const {a,b,runPair,charged,api,cost,copies,id,row,check}=await example(t,mode);
      const left=post('left',[picture],null,'general');
      const right=post('right',[picture],null,'messages');
      const status=await runPair([[a,left],[a,right]]);
      assert.deepEqual([...status].sort(),[200,413]);
      const [win,lose]=status[0]===200?[left,right]:[right,left];
      assert.equal(row(win.ticket).board,win.board);
      assert.equal(row(win.ticket).author,a.id);
      assert.equal(row(lose.ticket),undefined);
      assert.equal(charged(a.id),budget);
      await api(a,win);
      await api(a,lose,413);
      assert.equal(copies(win.ticket),1);
      assert.equal(copies(lose.ticket),0);
      await api(a,post('words still work',[],null,lose.board));
      await api(b,post('another account',[picture],null,win.board));
      assert.equal(charged(a.id),budget);
      assert.equal(charged(b.id),cost);
      await api(a,remove(id(win.ticket)));
      assert.equal(charged(a.id),budget-cost);
      await api(a,lose);
      assert.equal(copies(lose.ticket),1);
      assert.equal(row(lose.ticket).board,lose.board);
      assert.equal(row(win.ticket).removed,1);
      assert.equal(charged(a.id),budget);
      assert.equal(charged(b.id),cost);
      check();
    });
  }
  // Independently written from WD-27's report in #114 (8133373353).
  // Each visitor has a separate isolate, account context and database connection.
  for(const mode of ['wal','delete']){
    test(mode+' · four image submissions on three boards and a text post compete for the last space',async t=>{
      const {a,b,api,runGroup,charged,cost,id,row,copies,check}=await example(t,mode);
      const images=['general','messages','watch','general'].map((board,i)=>
        post('image '+i,[picture],null,board));
      const text=post('text still fits',[],null,'messages');
      const requests=images.map(note=>[a,note]);
      const result=await runGroup([...requests,[a,text]]);
      function verify(status,writer){
        assert.deepEqual(status.toSorted((x,y)=>x-y),[200,413,413,413]);
        const winner=status.indexOf(200);
        for(const [i,n] of images.entries()){
          if(i===winner){
            const saved=row(n.ticket);
            assert.equal(copies(n.ticket),1);
            assert.equal(saved.board,n.board);
            assert.equal(saved.author,writer.id);
            assert.equal(saved.body,n.body);
            assert.equal(saved.removed,0);
          }else assert.equal(row(n.ticket),undefined);
        }
        return winner;
      }
      const win=verify(result.slice(0,4),a);
      assert.equal(result[4],200);
      assert.equal(copies(text.ticket),1);
      assert.equal(row(text.ticket).board,text.board);
      assert.equal(row(text.ticket).body,text.body);
      assert.equal(charged(a.id),budget);
      assert.equal(charged(b.id),0);
      const other=post('separate visitor',[picture],null,'watch');
      // Retry all tickets while a different profile adds its own photo.
      const again=await runGroup([...requests,[a,text],[b,other]]);
      assert.deepEqual(again,[...result,200]);
      assert.equal(verify(again.slice(0,4),a),win);
      assert.equal(copies(text.ticket),1);
      assert.equal(copies(other.ticket),1);
      assert.equal(row(other.ticket).author,b.id);
      assert.equal(row(other.ticket).board,other.board);
      assert.equal(charged(b.id),cost);
      assert.equal(charged(a.id),budget);
      await api(a,remove(id(images[win].ticket)));
      assert.equal(charged(a.id),budget-cost);
      assert.equal(row(images[win].ticket).removed,1);
      const lost=images.filter((_,i)=>i!==win);
      const resubmitted=await runGroup(lost.map(note=>[a,note]));
      assert.deepEqual(resubmitted.toSorted((x,y)=>x-y),[200,413,413]);
      const next=lost[resubmitted.indexOf(200)];
      for(const note of lost)assert.equal(copies(note.ticket),Number(note===next));
      assert.equal(row(next.ticket).board,next.board);
      assert.equal(row(next.ticket).author,a.id);
      assert.equal(charged(a.id),budget);
      assert.equal(charged(b.id),cost);
      check();
    });
  }
  test('a fitting image beats two attachments with the small request submitted first',async t=>{
    const {a,runPair,charged,copies,check}=await example(t,'wal');
    const small=post('fits',[picture],null,'watch');
    const big=post('two images',[picture,{...picture,alt:'dawn'}],null,'messages');
    assert.deepEqual(await runPair([[a,small],[a,big]]),[200,413]);
    assert.equal(copies(small.ticket),1);
    assert.equal(copies(big.ticket),0);
    assert.equal(charged(a.id),budget);
    check();
  });
  test('reply versus unrelated post, then removal and retry preserve the parent',async t=>{
    const {a,b,runPair,charged,api,row,id,check}=await example(t,'wal');
    const parent=post('parent',[],null,'watch');
    await api(b,parent);
    const reply=post('answer',[picture],id(parent.ticket),'watch');
    const fresh=post('new',[picture],null,'messages');
    const status=await runPair([[a,reply],[a,fresh]]);
    assert.deepEqual([...status].sort(),[200,413]);
    const [win,lose]=status[0]===200?[reply,fresh]:[fresh,reply];
    assert.equal(row(lose.ticket),undefined);
    assert.equal(charged(a.id),budget);
    await api(a,remove(id(win.ticket)));
    await api(a,lose);
    assert.equal(row(reply.ticket).parent,id(parent.ticket));
    assert.equal(row(fresh.ticket).parent,null);
    assert.equal(row(reply.ticket).board,'watch');
    assert.equal(row(fresh.ticket).board,'messages');
    assert.equal(charged(a.id),budget);
    check();
  });
  test('simultaneous retries write once even when only one copy fits',async t=>{
    const {a,runPair,charged,copies,check}=await example(t,'wal');
    const same=post('one publication',[picture]);
    assert.deepEqual(await runPair([[a,same],[a,same]]),[200,200]);
    assert.equal(copies(same.ticket),1);
    assert.equal(charged(a.id),budget);
    check();
  });
  test('one ticket reused on a different board cannot acknowledge both posts',async t=>{
    const {a,runPair,charged,copies,row,check}=await example(t,'wal');
    const one=post('one ticket',[picture]);
    const two={...one,board:'messages'};
    const result=await runPair([[a,one],[a,two]]);
    assert.deepEqual([...result].sort(),[200,409]);
    assert.equal(copies(one.ticket),1);
    assert.equal(row(one.ticket).board,result[0]===200?one.board:two.board);
    assert.equal(charged(a.id),budget);
    check();
  });
  test('a large submission cannot occupy the space for one smaller attachment',async t=>{
    const {a,runPair,charged,copies,check}=await example(t,'wal');
    const big=post('too much',[picture,{...picture,alt:'dawn'}],null,'messages');
    const small=post('fits',[picture]);
    assert.deepEqual(await runPair([[a,big],[a,small]]),[413,200]);
    assert.equal(copies(big.ticket),0);
    assert.equal(copies(small.ticket),1);
    assert.equal(charged(a.id),budget);
    check();
  });
  test('independent profiles can each use their own last space',async t=>{
    const {a,b,runPair,charged,prefill,cost,row,check}=await example(t,'wal');
    prefill(b.id,budget-cost);
    const first=post('mine',[picture],null,'watch');
    const second=post('yours',[picture],null,'messages');
    assert.deepEqual(await runPair([[a,first],[b,second]]),[200,200]);
    assert.equal(row(first.ticket).author,a.id);
    assert.equal(row(second.ticket).author,b.id);
    assert.equal(charged(a.id),budget);
    assert.equal(charged(b.id),budget);
    check();
  });
  test('a text-only post and the last allowed image can both land',async t=>{
    const {a,runPair,charged,row,check}=await example(t,'wal');
    const words=post('words only',[],null,'watch');
    const photo=post('last image',[picture],null,'general');
    assert.deepEqual(await runPair([[a,words],[a,photo]]),[200,200]);
    assert.equal(row(words.ticket).body,words.body);
    assert.equal(row(photo.ticket).board,photo.board);
    assert.equal(charged(a.id),budget);
    check();
  });
  for (const kind of ['like','recaw']) {
    test(kind+' and concurrent removal cannot leave a reaction on a removed post',async t=>{
      const {a,b,api,runPair,charged,row,get,id,cost,check}=await example(t,'wal');
      const note=post('last photo',[picture]);
      await api(a,note);
      const target=id(note.ticket);
      const [reacted,removed]=await runPair([[b,mark(target,kind)],[a,remove(target)]]);
      assert.equal(removed,200);
      assert.ok([200,404].includes(reacted));
      assert.equal(row(note.ticket).removed,1);
      assert.equal(get('SELECT count(*) n FROM marks WHERE note=?',target).n,0);
      assert.equal(charged(a.id),budget-cost);
      await api(b,mark(target,kind),404);
      check();
    });
  }
  test('a post in flight cannot restore an erased profile or its attachments',async t=>{
    const {a,b,api,runPair,charged,copies,row,get,cost,check}=await example(t,'wal');
    const other=post('independent',[picture],null,'messages');
    await api(b,other);
    const fresh=post('last photo',[picture]);
    const [published,erased]=await runPair([[a,fresh],[a,erase(a)]]);
    assert.equal(erased,200);
    assert.ok([200,409].includes(published));
    assert.equal(copies(fresh.ticket),0);
    assert.equal(get('SELECT count(*) n FROM notes WHERE author=? AND removed=0',a.id).n,0);
    assert.equal(get("SELECT count(*) n FROM notes WHERE author=? AND (photos<>'[]' OR photo_labels<>'[]')",a.id).n,0);
    assert.equal(charged(a.id),0);
    assert.equal(charged(b.id),cost);
    assert.equal(row(other.ticket).removed,0);
    await api(a,fresh,409);
    check();
  });
}
