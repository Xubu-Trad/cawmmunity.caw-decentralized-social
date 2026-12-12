// node --test test-post-media.mjs. Temporary local photo archive, no wallets.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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
});
