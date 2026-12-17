// A disposable, loopback-only launcher for the exact release Worker.
// Fictional visitors only. No persistent accounts, cookies from the public
// site, remote sign-in, remote calls, or connection to a hosted database.
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import assert from 'node:assert/strict';

const [dir,port='0',site='tech']=process.argv.slice(2);
assert(dir && /^\d{1,5}$/.test(port) && ['tech','codes'].includes(site));
const root=resolve(dir,'cawmmunity.'+site), origin='https://cawmmunity.'+site;
const {default:worker}=await import(pathToFileURL(join(root,'dist/server/index.js')));
const conn=new DatabaseSync(':memory:');
conn.exec('PRAGMA foreign_keys=ON');
if (site==='tech') for (const name of readdirSync(join(root,'drizzle')).sort()) {
  assert(/^\d+_[a-z_]+\.sql$/.test(name));
  conn.exec(readFileSync(join(root,'drizzle',name),'utf8'));
}
const DB={
  prepare(sql) {
    // node:sqlite handles numbered placeholders differently from D1.
    let last=0;
    const order=[];
    const text=sql.replace(/\?(\d*)/g,(_,n)=>{
      const num=n?Number(n):last+1;
      order.push(num-1);
      last=Math.max(num,last);
      return '?';
    });
    const prepared=conn.prepare(text);
    return {bind(...args) {
      assert.equal(args.length,last);
      const values=order.map(i=>args[i]);
      return {
        first:async()=>prepared.get(...values)??null,
        all:async()=>({results:prepared.all(...values)}),
        run:async()=>({meta:prepared.run(...values)})
      };
    }};
  },
  async batch(items) {
    conn.exec('BEGIN');
    try {
      const result=[];
      for (const item of items) result.push(await item.run());
      conn.exec('COMMIT');
      return result;
    } catch (e) {conn.exec('ROLLBACK');throw e;}
  }
};
const PEOPLE=['nightferry','willowink','paperlantern','reedflute'];
const visitor=name=>'fictional-loopback-'+name;
const enc=new TextEncoder();
if (site==='tech') {
  for (const [n,name] of PEOPLE.entries()) {
    const principal=Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode('CAW.web.v1/'+visitor(name)))).toString('hex');
    conn.prepare('INSERT INTO hunters(principal,name,about) VALUES(?,?,?)').run(principal,name,[
      'Drawing the towers along the eastern shore.','I keep notes on what the tide leaves behind.',
      'Woodcuts, maps, and a lantern for the way back.','Listening for the first crow of the morning.'][n]);
  }
  const samples=[
    [4,'feed',null,'Somewhere between the bells of the watchtower and the river I lost the path. Has anyone found the way back from the old gardens? #FieldNotes'],
    [3,'feed',1,'Look for a paper lantern hanging above the low stone wall. Follow the winding path uphill.'],
    [2,'feed',2,'And listen. The wind chimes are easier to find than the gate.'],
    [1,'feed',null,'A margin note from the archive\n\nIf the original reader disappeared tomorrow, what would you want to carry into the next one? I’d start with the conversations.'],
    [2,'feed',null,'月の光が石段を照らす。夜明けに、またここで。\n\nThe moon lights the stone steps. Meet me here again at dawn.'],
    [4,'feed',5,'I’ll bring a lantern.'],
    [1,'messages',null,'A question for the public Whispers board. How should we label a public reply?'],
    [3,'workshop',null,'A print from the workshop\n\nI carved a different feather into each corner of the block. The ink’s still wet.'],
    [4,'feed',null,'The first light over the valley\n\nI sketched the silhouette of the village at dawn. Should the shapes on the ridge be cedars or crows? #MoonlitVale'],
    [3,'feed',9,'Crows. Just three, so you can see the dawn between their wings.'],
    [2,'feed',9,'Try a single cedar on the ridge and a flock just above it.'],
    [1,'feed',11,'That’s how I remember the old road, too.'],
    [3,'feed',null,'Night watch · An invitation\n\nLeave one line here for the next person who finds this place. I’ll start.\n\n**No single keeper holds every key.** #NightWatch'],
  ];
  samples.forEach(([author,board,parent,body],i)=>
    conn.prepare('INSERT INTO notes(author,board,parent,body,request,stamp) VALUES(?,?,?,?,?,?)')
      .run(author,board,parent,body,randomUUID(),Date.now()-(samples.length-i)*168000));
  conn.exec("INSERT INTO marks VALUES(1,9,'like'),(2,9,'recaw'),(3,9,'like'),(4,13,'like')");
}
const fixtures=new Map();
function mock(request,response,url,local) {
  const cookies=(request.headers.cookie||'').split(/;\s*/);
  const handle=cookies.find(x=>x.startsWith('loopback_only='))?.slice('loopback_only='.length);
  const name=fixtures.get(handle);
  const target=new URL(url.searchParams.get('return_to')||'/',local);
  if (target.origin!==local || target.username || target.password) throw Error();
  const signout=url.pathname==='/signout-with-chatgpt';
  const choice=url.searchParams.get('fixture');
  const choices=[...PEOPLE,'inkstone'];
  if (signout || url.pathname==='/signin-with-chatgpt') {
    if (!signout && !choices.includes(choice)) {
      response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"});
      const href=encodeURIComponent(target.href);
      response.end('<title>Local test only</title><h1>Local test only · Choose a fictional profile</h1>'+
        '<p>No ChatGPT access or public posts. Everything stays on this test server.</p>'+
        choices.map(v=>'<p><a href="/signin-with-chatgpt?fixture='+v+'&amp;return_to='+href+'">'+v+'</a></p>').join(''));
      return null;
    }
    fixtures.delete(handle);
    const id=signout?'':randomUUID();
    if (id) fixtures.set(id,choice);
    response.writeHead(303,{'Set-Cookie':'loopback_only='+id+'; Path=/; SameSite=Lax; HttpOnly'+(id?'':'; Max-Age=0'),
      Location:target.href, 'Cache-Control':'private, no-store'});
    response.end(); return null;
  }
  return name||'';
}
const server=createServer(async (req,res)=>{
  try {
    const host='127.0.0.1:'+server.address().port;
    const local='http://'+host;
    const url=new URL(req.url,local);
    if (req.headers.host!==host || req.socket.remoteAddress!=='127.0.0.1' ||
        url.origin!==local || url.username || url.password ||
        (req.headers.origin && req.headers.origin!==local)) {
      res.writeHead(403).end(); return;
    }
    const name=mock(req,res,url,local);
    if (name===null) return;
    const headers=new Headers();
    for (const key of ['content-type','content-length','sec-fetch-site','x-caw-view','x-caw-request','range'])
      if (req.headers[key]) headers.set(key,req.headers[key]);
    if (req.headers.origin===local) headers.set('origin',origin);
    if (name) headers.set('oai-authenticated-user-id',visitor(name));
    const options={method:req.method,headers};
    if (req.method==='POST') Object.assign(options,{body:req,duplex:'half'});
    const response=await worker.fetch(new Request(origin+url.pathname+url.search,options),{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    if (!res.headersSent) res.writeHead(500);
    res.end();
    console.error('Local fixture failure',error.name);
  }
});
server.listen(Number(port),'127.0.0.1');
await once(server,'listening');
console.log('http://127.0.0.1:'+server.address().port);
