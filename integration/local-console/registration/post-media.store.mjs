// Local public images are deliberately separate from private DM envelopes.
import {DatabaseSync} from 'node:sqlite';
import {join,isAbsolute} from 'node:path';
import {homedir} from 'node:os';
import {mkdirSync} from 'node:fs';
import {journalJPEG,digestPhoto,maxBytes} from './post-media.mjs';

export function mediaStore(config,relayPort) {
  const folder=process.env.CAW_DM_HOME||join(homedir(),'.community-caw','local-dm');
  const scope=[config.genesis,config.registry,config.actions.funded||config.actions.posts].join('/');
  let db;
  function open(){
    if(db)return db;
    if(!isAbsolute(folder))throw Error('A local portal home is required.');
    const dir=join(folder,'public-post-media');
    mkdirSync(dir,{recursive:true,mode:0o700});
    const database=new DatabaseSync(join(dir,'pictures.sqlite'));
    database.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS media(scope TEXT, digest TEXT, jpeg BLOB NOT NULL, PRIMARY KEY(scope,digest))');
    db=database;
    return db;
  }
  // Use a single insert for the quota and per-deployment deduplication.
  function save(hash,bytes){
    const limit=128*1024*1024;
    const result=open().prepare('INSERT OR IGNORE INTO media(scope,digest,jpeg) '+
      'SELECT ?,?,? FROM (SELECT coalesce(sum(length(jpeg)),0) AS used,count(*) AS pictures '+
      'FROM media WHERE scope=?) WHERE used<=? AND pictures<512')
      .run(scope,hash,bytes,scope,limit-bytes.length);
    return result.changes || db.prepare('SELECT 1 FROM media WHERE scope=? AND digest=?').get(scope,hash);
  }
  async function serve(req,res,host) {
    const match=/^\/post-media\/([0-9a-f]{64})$/.exec(req.url);
    const put=req.method==='PUT';
    if(!match || (!put && req.method!=='GET'))return res.writeHead(404).end();
    const hash=match[1];
    if(put && (config.readOnly || req.headers.origin!=='http://'+host ||
       req.headers['content-type']!=='image/jpeg'))return res.writeHead(403).end();
    let bytes;
    if(put){
      const size=Number(req.headers['content-length']);
      if(!Number.isInteger(size) || size<1 || size>maxBytes)return res.writeHead(413).end();
      const chunks=[];
      let n=0;
      for await(const chunk of req){
        n+=chunk.length;
        if(n>size)return res.writeHead(413).end();
        chunks.push(chunk);
      }
      bytes=Buffer.concat(chunks);
      if(n!==size || !journalJPEG(bytes) || await digestPhoto(bytes)!==hash)return res.writeHead(400).end();
    }
    if(relayPort) {
      // The separately served local client never creates an archive of its own.
      const origin='http://127.0.0.1:'+relayPort;
      const result=await fetch(origin+'/post-media/'+hash,{method:req.method,body:bytes,
        headers:put?{'Content-Type':'image/jpeg',Origin:origin}:{},redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!result.ok)return res.writeHead(result.status).end();
      if(!put) {
        const size=Number(result.headers.get('content-length'));
        if(!Number.isInteger(size) || size<1 || size>maxBytes || result.headers.get('content-type')!=='image/jpeg')
          return res.writeHead(502).end();
        bytes=new Uint8Array(await result.arrayBuffer());
        if(bytes.length!==size)return res.writeHead(502).end();
      }
    }else if(put){
      if(!save(hash,bytes))return res.writeHead(507).end();
    }else{
      bytes=open().prepare('SELECT jpeg FROM media WHERE scope=? AND digest=?').get(scope,hash)?.jpeg;
    }
    if(put)return res.writeHead(204).end();
    if(!bytes || !journalJPEG(bytes) || await digestPhoto(bytes)!==hash)return res.writeHead(404).end();
    res.setHeader('Content-Type','image/jpeg');
    res.setHeader('Content-Length',bytes.length);
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.end(bytes);
  }
  return {serve,close:()=>db?.close()};
}
