// Offline reading preview on a random loopback port. No login, wallet
// simulator, database or external server in this process. Stop with Enter.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createInterface} from 'node:readline';
const folder=resolve(process.argv[2]||'preview');
const types={js:'text/javascript',css:'text/css',html:'text/html',txt:'text/plain',json:'application/json',webp:'image/webp',svg:'image/svg+xml',mp3:'audio/mpeg',woff2:'font/woff2'};
const served=new Map();
for(const line of readFileSync(join(folder,'SHA256SUMS'),'utf8').trimEnd().split('\n')){
  const [,sha,domain,key]=/^([a-f0-9]{64})  (cawmmunity\.(?:codes|tech))\/([\w.-]+)$/.exec(line);
  const type=types[key.split('.').at(-1)];
  const bytes=readFileSync(join(folder,domain,key));
  if(!type || createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Check '+key);
  served.set(domain+'/'+key,{type,file:join(folder,domain,key)});
}
const servers=[];
for(const site of ['tech','codes']){
  const server=createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    if(req.headers.host!==host || !['GET','HEAD'].includes(req.method)){res.writeHead(403).end();return;}
    const url=new URL(req.url,'http://'+host);
    const path=url.pathname==='/'?'/index.html':url.pathname;
    const asset=served.get('cawmmunity.'+site+path);
    if(!asset){
      res.writeHead(404,{'Content-Type':'application/json'}).end('{"error":"Offline reading copy"}');
      return;
    }
    res.writeHead(200,{'Content-Type':asset.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(req.method==='HEAD'?undefined:readFileSync(asset.file));
  });
  servers.push(server);
  await new Promise((ok,fail)=>server.on('error',fail).listen(0,'127.0.0.1',ok));
  console.log(site+' http://127.0.0.1:'+server.address().port+'/');
}
console.log('Local reading copies. No sign-in. Press Enter to close.');
const stop=createInterface({input:process.stdin});
stop.once('line',()=>stop.close());
stop.once('close',()=>{for(const server of servers)server.close();});
