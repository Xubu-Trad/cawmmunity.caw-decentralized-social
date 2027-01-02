// Shared child-process fixture for final directory sync failures.
// Imported only by tests. A capture command has no fault or clock switch.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const command=fileURLToPath(new URL('./common-source.mjs',import.meta.url));
const warning='UNCONFIRMED.txt';

// R-04. Interpose at exactly the final directory sync in a disposable child.
// No failure switch or alternative clock is available in the real command.
export const finalCases=['complete','sync','withdraw','unmarked','occupied','killed','lost','broken','short'];
export const pairCases=[...finalCases,'partial-first','partial-last'];
export async function finalSync(at,cwd,args,outputs,scenario,fd='ignore'){
  const script=[
    "import fs from 'node:fs';import {mock} from 'node:test';",
    "import {syncBuiltinESMExports} from 'node:module';import {pathToFileURL} from 'node:url';",
    "const scenario="+JSON.stringify(scenario)+",outputs="+JSON.stringify(outputs)+";",
    "const sync=fs.fsyncSync,unlink=fs.unlinkSync,open=fs.openSync;",
    "let reached=false;const marker='UNCONFIRMED.txt';",
    "mock.method(Date,'now',()=>"+String(at*1000)+");",
    "mock.method(fs,'fsyncSync',fd=>{",
    " if(!reached&&fs.fstatSync(fd).isDirectory()&&!fs.existsSync(marker)&&outputs.every(f=>fs.existsSync(f))){",
    "  reached=true;",
    "  if(scenario==='killed')process.kill(process.pid,'SIGKILL');",
    "  if(scenario==='occupied')fs.writeFileSync(marker,'reserved',{mode:0o600,flag:'wx'});",
    "  if(!['complete','lost','broken','short'].includes(scenario))throw Error('final sync');",
    " }",
    " return sync(fd);",
    "});",
    "const write=fs.writeSync;",
    "mock.method(fs,'writeSync',(fd,...args)=>{",
    " if(reached&&fd===1&&scenario==='short')return write(fd,Buffer.from('LOC'));",
    " return write(fd,...args);",
    "});",
    "mock.method(fs,'unlinkSync',f=>{",
    " if(reached&&((scenario==='partial-first'&&f===outputs[0])||(scenario==='partial-last'&&f===outputs[1])))throw Error('partial');",
    " if(reached&&outputs.includes(f)&&['withdraw','unmarked'].includes(scenario))throw Error('withdrawal');",
    " return unlink(f);",
    "});",
    "mock.method(fs,'openSync',(f,...args)=>{",
    " if(reached&&f===marker&&scenario==='unmarked')throw Error('warning');",
    " return open(f,...args);",
    "});",
    "syncBuiltinESMExports();process.on('exit',()=>{if(!reached)process.exitCode=81});",
    "await import(pathToFileURL(process.argv[1]).href);"
  ].join('\n');
  const outcome=await new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,['--input-type=module','-e',script,command,...args],
      {cwd,timeout:18000,stdio:[fd,scenario==='lost'?'ignore':'pipe','pipe']});
    // Close the actual pipe before the child reaches its last write.
    if(scenario==='broken')proc.stdout.destroy();
    let out='',err='';
    proc.stdout?.on('data',x=>out+=x);
    proc.stderr.on('data',x=>err+=x);
    proc.on('error',reject);
    proc.on('close',(status,signal)=>resolve({status,signal,out,err}));
  });
  assert(['observe-outside','observe-execution','extract-outside'].includes(args[0]));
  const report=args[0]==='observe-execution'
    ?'LOCAL EXECUTION VIEW ONLY. Retain the pin separately. No trust claim.\n'
    :args[0]==='observe-outside'
    ?'LOCAL OUTSIDE VIEW ONLY. Retain the pin separately. No trust claim.\n'
    :'LOCAL NOTE ONLY. No sender, origin or custody authenticated.\n';
  const exited=['complete','lost'].includes(scenario),killed=scenario==='killed';
  assert.deepEqual(outcome,{
    status:killed?null:exited?0:2,signal:killed?'SIGKILL':null,
    out:scenario==='complete'?report:scenario==='short'?'LOC':'',
    err:exited||killed?'':'INCOMPLETE. Keep records private. Complete-looking files may remain. Do not use them without confirmation.\n'
  },scenario);
  const partial=scenario.startsWith('partial-');
  const marked=partial||['sync','withdraw','occupied'].includes(scenario);
  const left=exited||killed||scenario==='short'||scenario==='broken'||scenario==='withdraw'||scenario==='unmarked';
  const kept=partial?[outputs[scenario==='partial-first'?0:1]]:left?outputs:[];
  const inputs=args[0]==='extract-outside'?['outside-view.json']:[];
  assert.deepEqual(readdirSync(cwd).sort(),[
    ...inputs,...kept,...(marked?[warning]:[])
  ].sort(),scenario);
  if(marked){
    const text=readFileSync(join(cwd,warning),'utf8');
    if(scenario==='occupied')assert.equal(text,'reserved');
    else assert.match(text,/^Unconfirmed local files/);
  }
  return left;
}
