// Loopback only. Run from a checkout or an unpacked review directory.
// There is no hosted sign-in, wallet or public data in this manual preview.
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';

const home=fileURLToPath(new URL('../',import.meta.url));
const path=resolve(process.argv[2]||join(home,'preview'));
if(process.argv.length>3)throw Error('Usage: node sites/access/preview.mjs [preview]');
const work=mkdtempSync(join(tmpdir(),'caw-preview-'));
try{
  const host='cawmmunity.tech';
  const dist=join(work,'dist',host);
  mkdirSync(dist,{recursive:true});
  // Only compile listed local files. Always run the host from this checkout.
  const listed=readFileSync(join(path,'SHA256SUMS'),'utf8').trim().split('\n');
  for(const entry of listed){
    const [,pin,folder,file]=/^([0-9a-f]{64})  (cawmmunity\.(?:tech|codes))\/([a-z0-9][a-z0-9.-]*)$/.exec(entry);
    if(folder!==host)continue;
    const data=readFileSync(join(path,folder,file));
    if(createHash('sha256').update(data).digest('hex')!==pin)throw Error('Changed file '+file);
    writeFileSync(join(dist,file),data,{flag:'wx'});
  }
  for(const part of ['test-host.mjs','build-worker.mjs','flock-api.mjs','drizzle'])
    cpSync(join(home,part),join(work,part),{recursive:true});
  const child=spawn(process.execPath,[join(work,'test-host.mjs'),'--serve'],{stdio:['pipe','pipe','inherit']});
  const done=once(child,'close');
  const stop=()=>child.stdin.end();
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  let prompt;
  try{
    for await(const line of createInterface({input:child.stdout})){
      if(prompt||!/^http:\/\/127\.0\.0\.1:\d+$/.test(line))throw Error('Unexpected preview host');
      console.log('Local preview only. Sign-in is unavailable. Close with Enter.');
      console.log('手元でのプレビューです。ログインはできません。終了するには Enter キーを押してください。');
      console.log(line+'/#~ja/');
      console.log(line+'/codes.html#~ja/');
      console.log(line+'/#~en/');
      prompt=createInterface({input:process.stdin});
      prompt.once('line',()=>prompt.close());
      prompt.once('close',stop);
    }
    const [code]=await done;
    if(!prompt || code!==0)throw Error('Preview stopped unexpectedly');
  }finally{
    prompt?.close();
    stop();
    await done;
  }
}finally{
  rmSync(work,{recursive:true,force:true});
}
