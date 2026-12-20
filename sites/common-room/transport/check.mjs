// Node 24 or newer. Known CAW domains/GETs only in live mode. No browser state.
// Local mode uses the built workers, no D1 connection, and synthetic identities.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const [mode, ...args] = process.argv.slice(2);
const local=mode==='local', sites=['codes','tech'];
assert((local&&args.length===4)||(mode==='live'&&args.length===3&&['both',...sites].includes(args[0])),
  'local CODES_ROOT TECH_ROOT MINIMUM_SECONDS OUTPUT.json | live both|codes|tech MINIMUM_SECONDS OUTPUT.json');
const threshold=Number(args.at(-2)), dest=args.at(-1);
assert(Number.isSafeInteger(threshold)&&threshold>0);
const domains=local||args[0]==='both'?sites:[args[0]];
const result={utc:new Date().toISOString(),mode,threshold,sites:{},requests:0,violations:0};
const hash=b=>createHash('sha256').update(b).digest('hex');
const dateid=()=>randomUUID();
const fake={
  prepare(sql) {
    assert(/^SELECT /.test(sql),'Unexpected non-read in synthetic database');
    return {bind(){return {first:async()=>null,all:async()=>({results:[]})}}};
  }
};
async function emulate(site,mod) {
  // Requests only travel over a local loopback port. Model the platform's HTTPS
  // request at the worker boundary, plus its already-verified test identities.
  const server=createServer(async(req,res)=>{
    try {
      let host=(req.headers['x-local-www']?'www.':'')+'cawmmunity.'+site;
      const headers=new Headers(req.headers);
      headers.delete('x-local-www');
      headers.delete('host');
      const request=new Request('https://'+host+req.url,{method:req.method,headers});
      const answer=await mod.fetch(request,{DB:fake});
      res.writeHead(answer.status,Object.fromEntries(answer.headers));
      res.end(new Uint8Array(await answer.arrayBuffer()));
    } catch {res.writeHead(599);res.end();}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return server;
}
for (const site of domains) {
  const host='cawmmunity.'+site, origin='https://'+host;
  const peer=site==='codes'?'tech':'codes', other='https://cawmmunity.'+peer+'/';
  const record=result.sites[site]={requests:[]};
  let worker,server;
  if(local) {
    const file=resolve(args[sites.indexOf(site)],'dist/server/index.js');
    const html=readFileSync(resolve(args[sites.indexOf(site)],'public/index.html'),'utf8');
    assert(html.includes('href="'+origin+'/"'),'Bad checkout order');
    record.sha256=hash(readFileSync(file));
    worker=(await import(pathToFileURL(file))).default;
    server=await emulate(site,worker);
  }
  async function inspect(path,expected=200,options={}) {
    const {label=path,www=false,method='GET',headers={},kind='',location}=options;
    assert(local||(method==='GET'&&Object.keys(headers).every(k=>k==='X-CAW-View'&&headers[k]==='public')));
    const url=local?'http://127.0.0.1:'+server.address().port+path:'https://'+(www?'www.':'')+host+path;
    const row={label,problems:[]};
    const check=(ok,issue)=>{if(!ok)row.problems.push(issue)};
    record.requests.push(row);result.requests++;
    let context;
    try {
      const r=await fetch(url,{method,headers:{...headers,...(www&&local?{'x-local-www':'1'}:{})},
        redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(30000)});
      const h=k=>r.headers.get(k)??'';
      row.status=r.status;
      check(row.status===expected,'status');
      const sts=h('strict-transport-security');
      const parsed=/^max-age=(\d+)\s*;?$/i.exec(sts);
      row.maxAge=parsed?Number(parsed[1]):null;
      check(row.maxAge>=threshold,sts?'HSTS invalid, short, duplicated, or overbroad':'HSTS missing');
      if(location)check(h('location')===location,'location');
      const content=Buffer.from(await r.arrayBuffer());
      if(method==='HEAD') check(!content.length,'HEAD response body');
      if(kind==='html'||kind==='asset'){
        check(h('x-content-type-options')==='nosniff','nosniff');
        check(h('referrer-policy')==='no-referrer','referrer-policy');
        check(h('x-frame-options')==='DENY','frame options');
        check(h('permissions-policy').includes('payment=()'),'blocked payments');
      }
      if(kind==='html'){
        const policy=h('content-security-policy').split(';').map(v=>v.trim());
        check(["default-src 'none'","script-src 'self'","object-src 'none'","frame-ancestors 'none'"]
              .every(k=>policy.includes(k))&&!/unsafe-eval|unsafe-inline/.test(policy.join(' ')),'page policy');
        check(h('cache-control').includes('no-store'),'document no-store');
        if(path==='/'&&method==='GET'){
          record.reading=/<meta name="caw-version" content="([^"]{1,120})"/.exec(content.toString())?.[1];
          check(!!record.reading,'reading stamp');
        }
      }
      if(kind==='asset'&&method==='GET') {
        row.sha256=hash(content);
        if(local)check(row.sha256===hash(readFileSync(resolve(args[sites.indexOf(site)],'public',path.slice(1)))),'asset differs');
      }
      if(kind.startsWith('api')){
        check(h('cache-control').includes('no-store')&&h('cache-control').includes('private'),'private no-store');
        check(h('x-content-type-options')==='nosniff','API nosniff');
        context=h('x-caw-context');
        if(kind==='apiGuest') {
          const data=JSON.parse(content);
          check(data.signedIn===false&&data.me===null&&Array.isArray(data.posts)&&!context,'guest state');
        }
        if(kind==='apiEnter'){
          const data=JSON.parse(content);
          check(data.signedIn===true&&!!context,'synthetic sign-in context');
        }
        if(kind==='apiMismatch') check(h('x-caw-reset')==='1'&&!context,'context reset');
      }
    } catch(e){row.problems.push('request '+e.name);}
    result.violations+=row.problems.length;
    return context;
  }
  try{
    await inspect('/',200,{kind:'html'});
    await inspect('/reading.js',200,{kind:'asset'});
    await inspect('/reading.css',200,{kind:'asset'});
    await inspect('/wallet.js',200,{kind:'asset'});
    await inspect('/'+site+'-king.webp',200,{kind:'asset'});
    await inspect('/',308,{www:true,label:'www redirect',location:origin+'/'});
    await inspect('/'+peer,308,{location:other});
    if(site==='tech') {
      await inspect('/api/flock',200,{kind:'apiGuest',headers:{'X-CAW-View':'public'}});
    }
    if(local) {
      await inspect('/',200,{label:'HEAD homepage',method:'HEAD',kind:'html'});
      await inspect('/'+peer+'.html',308,{location:other});
      await inspect('/test-missing-file',404);
      await inspect('/',405,{label:'unsupported method',method:'OPTIONS'});
      if(site==='tech') {
        await inspect('/api/no-such-route',404);
        await inspect('/api/portrait/1',404,{kind:'api'});
        const hostUser={'oai-authenticated-user-id':'fictional-test-user-a'};
        const read={'X-CAW-View':'enter','X-CAW-Page':'16','X-CAW-Request':dateid()};
        await inspect('/api/flock',200,{label:'public default with synthetic host session',kind:'apiGuest',headers:hostUser});
        await inspect('/api/flock',401,{label:'requires sign-in',kind:'api',headers:read});
        const context=await inspect('/api/flock',200,{label:'explicit synthetic session',kind:'apiEnter',headers:{...hostUser,...read}});
        await inspect('/api/flock',409,{label:'synthetic account changed',kind:'apiMismatch',headers:{
          ...read,'X-CAW-Request':dateid(),'X-CAW-View':'0','X-CAW-Context':context??'',
          'oai-authenticated-user-id':'fictional-test-user-b'}});
      }
    }
  }finally{if(server){server.close();server.closeAllConnections();}}
}
writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(mode,result.requests,'responses,',result.violations,'issues');
for (const [site,values] of Object.entries(result.sites)) {
  const summary={};
  for(const row of values.requests)for(const failure of row.problems)(summary[failure]??=[]).push(row.label);
  console.log(site,values.reading,JSON.stringify(summary));
}
if(result.violations)process.exitCode=1;
