// Only the pinned public fictional example. Never pass participant records.
// A shell redirect can create an empty page even if its producer fails.
// Keep the entire result in memory until the producer has exited cleanly.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {deliverPage} from './deliver-page.mjs';
import {environment} from './route.mjs';

export const exampleDigest='c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b';
export const exampleLength=57308;
const ident=data=>createHash('sha256').update(data).digest('hex');

export function deliverExample(dir,result){
  assert(result&&result.status===0&&result.signal===null&&!result.error);
  assert(Buffer.isBuffer(result.stderr)&&result.stderr.length===0);
  const data=result.stdout;
  assert(Buffer.isBuffer(data)&&data.length===exampleLength&&ident(data)===exampleDigest);
  const page=deliverPage(dir,stage=>{
    writeFileSync(join(stage,'pending'),data,{flag:'wx',mode:0o600,flush:true});
    return true;
  },html=>{
    assert(ident(html)===exampleDigest);
    return exampleDigest;
  });
  assert(page.digest===exampleDigest&&page.bytes.equals(data));
  // The caller still has to observe this process complete successfully.
  // No file left by an interruption can testify about the earlier exit.
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===3&&process.versions.node.split('.')[0]==='24');
    environment();
    process.umask(0o077);
    const program=fileURLToPath(new URL('./isolated.mjs',import.meta.url));
    const child=spawnSync(process.execPath,[program,'--fictional-page'],{
      stdio:['ignore','pipe','pipe'],timeout:900000,maxBuffer:65536,killSignal:'SIGKILL',
      env:{HOME:process.env.HOME,PATH:process.env.PATH,LANG:'C.UTF-8',TMPDIR:'/tmp'}});
    deliverExample(process.argv[2],child);
    console.log('SAVED AND REOPENED. The fictional Journal matches. No independent recovery claim.');
  }catch{
    console.error('UNCONFIRMED. Leave the files untouched. Do not rely on this run.');
    process.exitCode=2;
  }
}
