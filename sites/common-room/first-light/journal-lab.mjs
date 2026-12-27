// Test-only helpers. Import the built handler directly, with fabricated profiles.
// No test may send a request over the network or open a deployment database.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {exampleDB} from '../../night-watch/example-db.mjs';
import {journalMedia} from '../../night-watch/media.mjs';

assert(process.env.CAW_TECH,'Set CAW_TECH to the built cawmmunity.tech directory');
const root=resolve(process.env.CAW_TECH);
globalThis.fetch=()=>{throw Error('Fixture attempted an external request.');};
const worker=(await import(pathToFileURL(join(root,'dist/server/index.js')))).default;
const origin='https://cawmmunity.tech';
const budget=16*1024*1024;
// A single neutral baseline JPEG block. No borrowed photographs, files or accounts.
function tile(shade=1) {
  const parts=[
    [255,216], [255,219,0,67,0,...Array(64).fill(shade)],
    [255,192,0,17,8,0,1,0,1,3,1,17,0,2,17,0,3,17,0],
    [255,196,0,38,0,1,...Array(15).fill(0),0,16,1,...Array(15).fill(0),0],
    [255,218,0,12,3,1,0,2,0,3,0,0,63,0,3,255,217]
  ];
  return Buffer.from(parts.flat()).toString('base64');
}
const picture={data:tile(),alt:'月 • lantern 🏮'};
const clips=journalMedia();
const audio={kind:'wav',data:clips.base64(clips.voice(new Float32Array([0,.1,-.1,0]))),alt:'bell'};
const post=(body,photos=[],parent=null,board='general')=>({action:'publish',ticket:randomUUID(),body,photos,parent,board});
const mark=(id,action='like',on=true)=>({id,action,on});
const remove=id=>({id,action:'remove'});
const erase=a=>({id:a.id,action:'erase',confirm:a.name});
const profile=(name,portrait=null)=>({action:'profile',name,about:'',portrait});


export {root,budget,tile,picture,audio,post,mark,remove,erase,profile};

export function client(DB) {
  const tags=new Set();
  async function call(who,data=null,path='/api/flock',custom={}) {
    const headers=new Headers({Origin:origin,'Sec-Fetch-Site':'same-origin'});
    if (who) {
      const tag=randomUUID();
      assert(!tags.has(tag));
      tags.add(tag);
      headers.set('oai-authenticated-user-id','invented-'+who.name);
      headers.set('X-CAW-Page','16');
      headers.set('X-CAW-Request',tag);
      headers.set('X-CAW-View',String(who.id??'enter'));
      if (who.ctx) headers.set('X-CAW-Context',who.ctx);
    }
    if (data) headers.set('Content-Type','application/json');
    for(const [key,val] of Object.entries(custom)) val===null?headers.delete(key):headers.set(key,val);
    const req=new Request(origin+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
    return worker.fetch(req,{DB});
  }
  async function api(who,data=null,status=200,path='/api/flock',custom={}) {
    const r=await call(who,data,path,custom);
    assert.equal(r.status,status,[data?.action||'GET',path,r.status].join(' '));
    assert.match(r.headers.get('Cache-Control'),/private, no-store/);
    assert.equal(r.headers.get('CDN-Cache-Control'),'no-store');
    const text=await r.text();
    assert.doesNotMatch(text,/invented-|principal|oai-authenticated|X-CAW-Context/);
    return JSON.parse(text);
  }
  async function joinMember(name) {
    const a={name};
    const enter=await call(a,null,'/api/flock?presence');
    assert.equal(enter.status,200);
    a.ctx=enter.headers.get('X-CAW-Context');
    assert.ok(a.ctx);
    a.id=(await enter.json()).viewer;
    assert.equal(a.id,0);
    a.id=(await api(a,profile(name))).viewer;
    assert.ok(a.id>0);
    return a;
  }
  return {call,api,joinMember};
}

export async function setup(t,{conn,DB}=exampleDB(root)) {
  t.after(()=>{if(conn.isOpen)conn.close();});
  const {call,api,joinMember}=client(DB);
  const get=(s,...values)=>conn.prepare(s).get(...values);
  const run=(s,...values)=>conn.prepare(s).run(...values);
  const a=await joinMember('pine'),b=await joinMember('moss');
  const charged=id=>get("SELECT COALESCE(sum(length(CAST(photos AS BLOB))+length(CAST(photo_labels AS BLOB))),0) n FROM notes WHERE author=? AND removed=0 AND photos<>'[]'",id).n;
  const id=ticket=>get('SELECT id FROM notes WHERE request=?',ticket).id;
  // Seed only private SQLite, not the website. Small rows approximate the stored
  // representation of historical posts, including pre-CID captions.
  function prefill(owner,n) {
    const insert=conn.prepare("INSERT INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) VALUES(?,?,?,NULL,?,?,?,?)");
    let rows=[];
    while(n>0) {
      const size=Math.min(n,1024*1024-(n>1024*1024&&n<1024*1024+32?32:0));
      assert(size>=8);
      const media=JSON.stringify(['a'.repeat(size-8)]),label='[""]';
      assert.equal(Buffer.byteLength(media)+Buffer.byteLength(label),size);
      rows.push(insert.run(owner,'earlier','general',1,randomUUID(),media,label).lastInsertRowid);
      n-=size;
    }
    return rows;
  }
  return {a,b,api,call,run,get,charged,prefill,id};
}
