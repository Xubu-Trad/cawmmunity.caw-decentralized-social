// node --test sites/test-flock.mjs (Node 24). No live site, account or database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flockAPI } from './flock-api.mjs';
import { testDatabase } from './test-host.mjs';

function fixture(t) {
  const db = testDatabase();
  t.after(() => db.close());
  const origin = 'http://127.0.0.1';
  function reader(label) {
    const call = async (query, body, status = 200) => {
      const headers = new Headers();
      if (label) headers.set('oai-authenticated-user-id', 'local-test-' + label);
      if (body) {
        headers.set('Origin', origin);
        headers.set('Content-Type', 'application/json');
      }
      const request = new Request(origin + '/api/flock' + query,
        {headers, method:body ? 'POST' : 'GET', body:JSON.stringify(body)});
      const response = await flockAPI(request, db);
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      if (body && status === 200 && body.action!=='export') assert.deepEqual(data, {ok:true});
      return data;
    };
    const write = (body, status) => call('', body, status);
    return {
      photo: (id,slot=0) => flockAPI(new Request(origin+'/api/photo/'+id+'/'+slot),db),
      write,
      exportData:(id,after=0,status)=>call('',{action:'export',id,after},status),
      read: (query = '') => call(query),
      profile: (name = label, about = '', status) =>
        write({action:'profile', name, about, portrait:null}, status),
      publish: (body, board = 'feed', parent = null, status, ticket = crypto.randomUUID()) =>
        write({action:'publish', body, board, parent, ticket}, status),
      mark: (action, id, on = true) => write({action, id, on}),
      remove: id => write({action:'remove', id}),
    };
  }
  return [reader('amber'), reader('indigo'), reader()];
}

test('leave the Journal without deleting other people’s replies',async t=>{
  const [a,b,g]=fixture(t);
  await a.profile('amber','Sunrise');
  await b.profile();
  const id=(await a.read()).me.id;
  const other=(await b.read()).me.id;
  await a.publish('Hello','general');
  const parent=(await g.read('?board=general')).posts[0].id;
  await b.publish('Welcome','general',parent);
  await a.mark('follow',other);
  await b.mark('follow',id);
  await a.mark('like',parent);
  await b.mark('recaw',parent);
  await g.exportData(id,0,401);
  await b.exportData(id,0,409);
  const copy=await a.exportData(id);
  assert.deepEqual(copy.profile,{name:'amber',about:'Sunrise',portrait:''});
  assert.deepEqual(copy.following,['indigo']);
  assert.equal(copy.note.body,'Hello');
  assert.deepEqual(copy.reactions,[{note:parent,action:'like'}]);
  assert.equal((await a.exportData(id,parent)).note,null);
  const erase={action:'erase',id,confirm:'amber'};
  await b.write(erase,409);
  await a.write({...erase,confirm:''},409);
  await a.write(erase);
  assert.equal((await a.read()).me,null);
  assert.equal((await g.read('?profile=amber')).author,null);
  const thread=await g.read('?post='+parent);
  assert.equal(thread.focus.removed,1);
  assert.equal(thread.focus.body,'');
  assert.equal(thread.focus.likes+thread.focus.shares,0);
  assert.equal(thread.posts[0].body,'Welcome');
  const {author}=await g.read('?profile=indigo');
  assert.equal(author.followers+author.following,0);
  await a.profile();
  assert.notEqual((await a.read()).me.id,id);
  await a.write(erase,409);
});

test('public reading, first profile, name availability and bio edits', async t => {
  const [a,b,guest] = fixture(t);
  const home = await guest.read();
  assert.equal(home.signedIn, false);
  assert.equal(home.me, null);
  assert.deepEqual(home.posts, []);
  const initial = await a.read();
  assert.equal(initial.signedIn, true);
  assert.equal(initial.me, null);
  await a.profile('amber', ' Dawn ');
  await b.profile('amber', '', 409);
  await b.profile();
  const {me} = await a.read();
  assert.equal(me.name, 'amber');
  assert.equal(me.about, 'Dawn');
  await a.profile('amber', 'Sunset');
  const {author} = await guest.read('?profile=amber');
  assert.equal(author.id, me.id);
  assert.equal(author.about, 'Sunset');
  assert.equal(author.revision, me.revision + 1);
  assert.equal((await b.read()).me.name, 'indigo');
});

test('public image posts, idempotent retries, metadata stripping, captions and removal', async t => {
  const [a,b,guest]=fixture(t);
  await a.profile();
  await b.profile();
  // A blank 2 × 1 Chromium canvas JPEG with an embedded color profile.
  const data='/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z';
  const photo={data,alt:'Blank canvas'};
  const submit={action:'publish',board:'threads',parent:null,ticket:crypto.randomUUID(),body:'',photos:[photo]};
  await guest.write(submit,401);
  await a.write({...submit,photos:[]},400);
  await a.write({...submit,photos:[photo,photo,photo,photo,photo]},400);
  await a.write({...submit,photos:[{data,alt:'x'.repeat(241)}]},400);
  for (const invalid of ['<svg/>', data.slice(0,-4), '/9j/'+('a'.repeat(305840)),null]) {
    await a.write({...submit,photos:[photo,{data:invalid,alt:''}]},400);
  }
  assert.deepEqual((await guest.read()).posts,[]);
  await a.write(submit);
  await a.write(submit);
  const {posts}=await guest.read();
  assert.equal(posts.length,1);
  assert.deepEqual(posts[0].photos,[photo.alt]);
  const id=posts[0].id;
  const response=await guest.photo(id);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'image/jpeg');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const image=Buffer.from(await response.arrayBuffer());
  assert.equal(image.includes('ICC_PROFILE'),false);
  assert.deepEqual([...image.subarray(0,4)],[255,216,255,219]);
  assert.equal((await guest.photo(id,1)).status,404);
  await b.write({action:'remove',id},404);
  assert.equal((await guest.photo(id)).status,200);
  await b.write({...submit,parent:id,photos:[photo,photo,photo,photo]});
  const reply=(await guest.read('?post='+id)).posts[0];
  assert.equal((await guest.photo(reply.id,3)).status,200);
  await a.remove(id);
  assert.equal((await guest.photo(id)).status,404);
  assert.deepEqual((await guest.read('?post='+id)).focus.photos,[]);
  assert.equal((await guest.photo(reply.id,3)).status,200);
});

test('publishing, retry, board membership, replies, thread discovery and removal', async t => {
  const [a,b,guest] = fixture(t);
  await a.profile();
  await b.profile();
  const ticket = crypto.randomUUID();
  for (let i=0; i<2; i++) await a.publish('First light', 'threads', null, 200, ticket);
  const {posts} = await guest.read();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].name, 'amber');
  assert.equal(posts[0].board, 'threads');
  const id = posts[0].id;
  assert.deepEqual((await b.read('?threads')).posts, []);
  await b.publish('Different board', 'feed', id, 409);
  await b.publish('Second light', 'threads', id);
  await a.publish('A different topic', 'custom');
  const conversation = await guest.read('?post=' + id);
  assert.equal(conversation.focus.body, 'First light');
  assert.equal(conversation.focus.replies, 1);
  assert.equal(conversation.posts.length, 1);
  assert.equal(conversation.posts[0].name, 'indigo');
  assert.equal(conversation.posts[0].parent, id);
  assert.deepEqual((await a.read('?board=threads')).posts.map(p=>p.body), ['Second light', 'First light']);
  assert.deepEqual((await a.read('?threads')).posts.map(p=>p.id), [id]);
  await a.remove(id);
  const remaining = await b.read('?post=' + id);
  assert.equal(remaining.focus.removed, 1);
  assert.equal(remaining.focus.body, '');
  assert.equal(remaining.posts[0].body, 'Second light');
  assert.deepEqual((await guest.read('?board=threads')).posts.map(p=>p.body), ['Second light']);
});

test('follow and unfollow, profile counts, per-reader reactions and recaw attribution', async t => {
  const [a,b,guest] = fixture(t);
  await a.profile();
  await b.profile();
  await a.publish('Seen at dawn');
  const [{id, author}] = (await b.read()).posts;
  assert.deepEqual((await b.read('?following')).posts, []);
  for (let i=0; i<2; i++) {
    await b.mark('follow', author);
    await b.mark('like', id);
    await b.mark('recaw', id);
  }
  const profile = await b.read('?profile=amber');
  assert.equal(profile.author.followers, 1);
  assert.equal(profile.author.followed, 1);
  const recaw = await guest.read('?profile=indigo');
  assert.equal(recaw.author.following, 1);
  assert.equal(recaw.posts[0].name, 'amber');
  const mine = (await b.read('?following')).posts[0];
  assert.deepEqual([mine.id, mine.liked, mine.shared, mine.followed], [id,1,1,1]);
  const other = (await a.read()).posts[0];
  assert.deepEqual([other.likes, other.shares, other.liked, other.shared], [1,1,0,0]);
  await b.mark('like', id, false);
  await b.mark('recaw', id, false);
  await b.mark('follow', author, false);
  assert.deepEqual((await b.read('?following')).posts, []);
  assert.deepEqual((await guest.read('?profile=indigo')).posts, []);
  const final = await b.read('?profile=amber');
  assert.equal(final.author.followers, 0);
  assert.equal(final.posts[0].likes, 0);
  assert.equal(final.posts[0].shares, 0);
});

test('420 Unicode characters, posting interval and stable pagination across board filters', async t => {
  const [a,b,guest] = fixture(t);
  await a.profile();
  await b.profile();
  const text = '🌙'.repeat(420);
  await a.publish(text + 'x', 'feed', null, 400);
  await a.publish(text);
  for (let i=0; i<11; i++) await a.publish('a' + i);
  await a.publish('too soon', 'feed', null, 429);
  for (let i=0; i<12; i++) await b.publish('b' + i);
  // Advance only the test clock to the next posting interval.
  t.mock.timers.enable({apis:['Date'], now:Date.now() + 61000});
  await a.publish('dusk');
  await a.publish('night');
  await b.publish('other board', 'palette');
  const first = await guest.read('?board=feed');
  assert.equal(first.more, true);
  assert.equal(first.posts.length, 25);
  assert.equal(first.posts[0].body, 'night');
  const next = await guest.read('?board=feed&before=' + first.posts.at(-1).id);
  assert.equal(next.more, false);
  assert.deepEqual(next.posts.map(post=>post.body), [text]);
});
