// Test transport for the packaged Workers. No sockets, user credentials or
// browser-controlled identities. Only process-local SQLite exists.
import { DatabaseSync } from 'node:sqlite';
import { createHash,randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
globalThis.fetch = () => { throw Error('Offline rehearsal'); };
const root=resolve(process.argv[2]);
const release=JSON.parse(readFileSync(join(root,'release.json')));
const workers=new Map();
for (const entry of release.sites) {
  const file = join(root,entry.domain,'dist/server/index.js');
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),entry.worker);
  workers.set(entry.domain,(await import(pathToFileURL(file))).default);
}
const db=new DatabaseSync(':memory:');
for(const migration of ['0000_flock.sql','0001_note_photos.sql'])
  db.exec(readFileSync(join(root,'cawmmunity.tech/drizzle',migration),'utf8'));
const DB={
  batch(items){
    db.exec('BEGIN');
    try{const rs=items.map(x=>x.run());db.exec('COMMIT');return rs;}
    catch(e){db.exec('ROLLBACK');throw e;}
  },
  prepare(sql){
    const q=db.prepare(sql);
    return {bind:(...a)=>({
      first:()=>q.get(...a)??null,all:()=>({results:q.all(...a)}),run:()=>({meta:q.run(...a)})
    })};
  }
};
const users=['','nightjar','lantern','signal','wren'];
async function read(site,path,body,user) {
  assert(workers.has(site) && path[0]==='/' && !path.startsWith('//'));
  assert(Number.isInteger(user) && users[user]!=null);
  const origin='https://'+site;
  const headers=new Headers();
  if(user)headers.set('oai-authenticated-user-id','offline-principal-'+users[user]);
  if(body){headers.set('origin',origin);headers.set('content-type','application/json');}
  const req=new Request(origin+path,{headers,method:body?'POST':'GET',body:body||undefined});
  return workers.get(site).fetch(req,site.endsWith('.tech')?{DB}:{});
}
async function fixture(user,data){
  const result=await read('cawmmunity.tech','/api/flock',JSON.stringify(data),user);
  assert.equal(result.status,200,await result.text());
}
for(let i=1;i<users.length;i++)await fixture(i,{action:'profile',name:users[i],about:'Local test profile',portrait:''});
async function post(user,body,parent=null,board='general'){
  await fixture(user,{action:'publish',body,board,parent,ticket:randomUUID(),photos:[]});
}
await post(1,'The protocol must belong to participants, not the deployer.');
await post(2,'If this interface goes away, what can I take with me?',1);
await post(1,'Start with the records. Keep the proof with the post.',2);
await post(3,'Does a profile carry the replies too?',1);
await post(2,'Use the archive to check the original thread.',1);
await post(3,'夜の工房で、また会いましょう。 مرحبًا بالأصدقاء');
await post(2,'A note for the workshop. Who is keeping the second copy?',null,'workshop');
await post(1,'This is a public board. Keep private details out of this thread.',null,'messages');
await post(2,'A'.repeat(420));
await post(1,'The protocol must belong to participants, not the deployer.');
await fixture(2,{action:'recaw',id:10,on:true});
const out=x=>process.stdout.write(JSON.stringify(x)+'\n');
out({ready:true,stamp:release.stamp});
for await(const line of createInterface({input:process.stdin})) {
  const request=JSON.parse(line);
  if(request.summary) {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
    out(Object.fromEntries(['hunters','notes','marks','flock'].map(table=>[table,db.prepare('SELECT count(*) AS total FROM '+table).get().total])));
    continue;
  }
  const {site,path,body,user}=request;
  const r=await read(site,path,body,user);
  out({status:r.status,headers:Object.fromEntries(r.headers),bytes:Buffer.from(await r.arrayBuffer()).toString('base64')});
}
db.close();
