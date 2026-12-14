import {createServer} from 'node:http';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bundle} from '../build.mjs';

async function content(rehearsal){
  const script=await bundle('adapter/'+(rehearsal?'rehearsal':'public')+'.mjs');
  const read=name=>readFileSync(new URL(name,import.meta.url));
  const page=read('./index.html').toString('utf8');
  const trialStart=page.indexOf('<section id="action"'),trialEnd=page.indexOf('<footer>');
  if(trialStart<0 || trialEnd<=trialStart)throw Error('Unexpected trial page layout');
  const html=rehearsal?page:page.slice(0,trialStart)+'</div>\n'+page.slice(trialEnd);
  const files=new Map([
    ['/', ['text/html; charset=utf-8',html]],
    ['/wallet.css',['text/css',read('./wallet.css')]],
    ['/entry.js',['text/javascript',script]],
    ['/vale.webp',['image/webp',read('../../../../integration/local-console/registration/web-art/vale0.webp')]]
  ]);
  return files;
}

export async function previewFiles(){
  const files=await content(false);
  return new Map([...files].map(([path,[,body]])=>[path==='/'?'index.html':path.slice(1),Buffer.from(body)]));
}

export async function handler({rehearsal=false,host,relays=[]}){
  const ports=relays.map(s=>{
    if(!rehearsal || !/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(s))throw Error('Only ephemeral local relay servers');
    return s;
  });
  const files=await content(rehearsal);
  if(rehearsal)files.set('/relays',['application/json',JSON.stringify(ports)]);
  return (req,res)=>{
    if(req.headers.host!==host() || req.method!=='GET' || !files.has(req.url))return res.writeHead(404).end();
    const [type,body]=files.get(req.url);
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self' "+ports.join(' ')});
    res.end(body);
  };
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length===4 && process.argv[2]==='--export'){
    const target=process.argv[3],files=await previewFiles();
    mkdirSync(target);
    for(const [name,body] of files)writeFileSync(join(target,name),body,{flag:'wx'});
  }else if(process.argv.length===2){
    const server=createServer(await handler({host:()=> '127.0.0.1:'+server.address().port}));
    server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
  }else throw Error('Use serve.mjs [--export NEW_DIRECTORY]');
}
