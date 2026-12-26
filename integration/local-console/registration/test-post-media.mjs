// node --test test-post-media.mjs. Temporary local photo archive, no wallets.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {mediaStore} from './post-media.store.mjs';
import {digestPhoto,journalJPEG,decodePhoto,photoTag,maxBytes} from './post-media.mjs';

// A 2 × 1 single-scan browser JPEG with its metadata removed.
const bytes=Buffer.from('/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z','base64');
const hash=await digestPhoto(bytes);

test('signed suffix, image-only post and 420-character budget',()=>{
  assert.equal(photoTag(hash).length,80);
  assert.deepEqual(decodePhoto(photoTag(hash)),{text:'',hash});
  const body='🌙'.repeat(340)+photoTag(hash);
  assert.equal(Array.from(body).length,420);
  assert.deepEqual(decodePhoto(body),{text:'🌙'.repeat(340),hash});
  for(const text of [body+'?',photoTag('a'.repeat(63)),photoTag('https://example.invalid/')])
    assert.deepEqual(decodePhoto(text),{text});
});

test('metadata-free JPEG, length bound and dimensions',()=>{
  assert.equal(journalJPEG(bytes),bytes);
  const tagged=Buffer.concat([bytes.subarray(0,2),Buffer.from('ffe1000645584946','hex'),bytes.subarray(2)]);
  assert.equal(journalJPEG(tagged),undefined);
  assert.deepEqual(Buffer.from(journalJPEG(tagged,true)),bytes);
  const large=Buffer.from(bytes);
  large.writeUInt16BE(1801,large.indexOf(Buffer.from('ffc0','hex'))+7);
  assert.equal(journalJPEG(large),undefined);
  assert.equal(journalJPEG(bytes.subarray(0,-1)),undefined);
  assert.equal(journalJPEG(Buffer.alloc(maxBytes+1)),undefined);
});

test('separate client, duplicate upload, restart, isolation and malformed input',async t=>{
  const previous=process.env.CAW_DM_HOME;
  const home=mkdtempSync(join(tmpdir(),'portal-media-'));
  process.env.CAW_DM_HOME=home;
  const servers=new Set();
  t.after(async()=>{
    for(const stop of servers)await stop();
    if(previous===undefined)delete process.env.CAW_DM_HOME;
    else process.env.CAW_DM_HOME=previous;
    rmSync(home,{recursive:true,force:true});
  });
  async function start(relayPort,genesis='a'){
    const store=mediaStore({genesis,registry:'test',actions:{funded:'funded'}},relayPort);
    const app=createServer((req,res)=>store.serve(req,res,req.headers.host));
    app.listen(0,'127.0.0.1');
    await once(app,'listening');
    const stop=async()=>{
      await new Promise(resolve=>app.close(resolve));
      store.close();
      servers.delete(stop);
    };
    servers.add(stop);
    const port=app.address().port,origin='http://127.0.0.1:'+port;
    const url=origin+'/post-media/'+hash;
    const put=async(body=bytes,from=origin,type='image/jpeg')=>
      (await fetch(url,{method:'PUT',body,headers:{Origin:from,'Content-Type':type}})).status;
    return {url,put,port,stop};
  }
  const relay=await start(),client=await start(relay.port);
  assert.equal(await client.put(bytes,'http://example.invalid'),403);
  assert.equal(await client.put(bytes,undefined,'text/plain'),403);
  assert.equal(await client.put(Buffer.alloc(maxBytes+1)),413);
  assert.equal(await client.put(Buffer.from('invalid')),400);
  const changed=Buffer.from(bytes);
  changed[changed.length-3]^=1;
  assert.equal(await client.put(changed),400);
  assert.equal((await fetch(client.url)).status,404);
  assert.equal(await client.put(),204);
  assert.equal(await client.put(),204);
  assert.deepEqual(Buffer.from(await (await fetch(client.url)).arrayBuffer()),bytes);
  await client.stop();
  await relay.stop();
  const after=await start(),other=await start(undefined,'b');
  assert.equal((await fetch(other.url)).status,404);
  assert.deepEqual(Buffer.from(await (await fetch(after.url)).arrayBuffer()),bytes);

  // Fill A's remaining slots directly with synthetic rows, without issuing
  // 511 HTTP requests. B shares the file, never A's quota or content.
  const db=new DatabaseSync(join(home,'public-post-media','pictures.sqlite'));
  const a='a/test/funded';
  try {
    db.exec('BEGIN');
    const add=db.prepare('INSERT INTO media(scope,digest,jpeg) VALUES(?,?,?)');
    for(let i=1;i<512;i++)add.run(a,'test'+i,bytes);
    db.exec('COMMIT');
    const counter=db.prepare('SELECT count(*) AS n FROM media WHERE scope=?');
    assert.equal(counter.get(a).n,512);
    assert.equal(await after.put(),204);
    assert.equal(counter.get(a).n,512);
    const alt=Buffer.from(bytes);
    alt[alt.length-3]^=1;
    assert.ok(journalJPEG(alt));
    const altHash=await digestPhoto(alt);
    const distinct=async app=>{
      const origin=new URL(app.url).origin;
      return (await fetch(origin+'/post-media/'+altHash,{method:'PUT',body:alt,
        headers:{Origin:origin,'Content-Type':'image/jpeg'}})).status;
    };
    assert.equal(await distinct(after),507);
    assert.equal(await other.put(),204);
    assert.equal(await distinct(other),204);
    // The byte limit applies even with few rows. Synthetic length() via
    // fixed-size zeros in temporary storage, never a live archive.
    db.prepare('DELETE FROM media WHERE scope=? AND digest<>?').run(a,hash);
    db.prepare('INSERT INTO media VALUES(?,?,zeroblob(?))').run(a,'padding',128*1024*1024-2*bytes.length+1);
    assert.equal(await distinct(after),507);
    assert.equal(await after.put(),204);
    const third=await start(undefined,'c');
    assert.equal(await third.put(),204);
    assert.equal(counter.get(a).n,2);
    assert.deepEqual(Buffer.from(await (await fetch(after.url)).arrayBuffer()),bytes);
  }finally{db.close()}
});
