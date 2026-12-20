// Linux-only front end for proof-repair.mjs. Keep the full node, original
// operator's files, statement of expected outcomes and network unavailable.
// The Python child runs in another read-only view without the requested keys.
import {spawnSync} from 'node:child_process';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {lstatSync,realpathSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {selection,privateResult} from '../state/state.mjs';
const here=p=>fileURLToPath(new URL(p,import.meta.url));
const viewFiles=[
  'rebuild.mjs','../state/plan.mjs','../logbook/recover.mjs','../logbook/reconcile.mjs',
  '../logbook/activity.mjs','../logbook/receipts.mjs','../logbook/ledger.mjs',
  '../logbook/rewards.mjs','../logbook/inventory.mjs',
  '../../../observer/headers.mjs','../../../observer/transport.mjs'
].map(here);
const launcher='/usr/bin/bwrap';
const runtimeFiles=[
  '../../../../../public/bounded-json.mjs',
  '../../../../../reference/ethereum-state-proof.mjs',
  '../../../../../reference/keccak256.mjs',
  '../../fragments/store.mjs','../../../funded-build.json',
  '../logbook/private-files.mjs','../state/account.mjs','../state/pieces.mjs',
  '../state/project.mjs','../state/read.mjs','../state/state.mjs','../state/trie.mjs',
  'ordinary.py','independent.py','receipt_projection.py','receipt_gap.py','replay_slots.py',
  'isolated-read.mjs','proof-repair.mjs'
].map(here);

function owned(path,dir){
  const s=lstatSync(path);
  assert(s.uid===process.getuid()&&!(s.mode&0o077)&&realpathSync(path)===path);
  assert(dir?s.isDirectory():s.isFile()&&s.nlink===1);
}

export function limited(argv){
  const [mode,directory,p,n,tip,binding]=argv;
  const view=mode==='--trial-summary'||mode==='--trial-name';
  const program=here(view?'rebuild.mjs':'proof-repair.mjs');
  assert(argv.length===6&&(view||['--plan','--answer','--trial-answer'].includes(mode)));
  const folder=resolve(directory),incoming=join(folder,'incoming');
  const exe=process.env.CAW_EELS_PYTHON,src=process.env.CAW_EELS_SOURCE;
  const runtime=dirname(dirname(realpathSync(exe))),venv=dirname(dirname(exe));
  const node=realpathSync(process.execPath);
  const code=here('../../../../../');
  assert(!folder.startsWith(code)&&!code.startsWith(folder+sep));
  assert(venv!==runtime&&dirname(exe)===join(venv,'bin'));
  owned(folder,true);owned(incoming,true);
  for(const f of [runtime,venv,src]){
    assert(resolve(f)===f&&f.split('/').length>3&&realpathSync(f)===f);
    assert(!folder.startsWith(f+sep)&&!f.startsWith(folder+sep)&&!code.startsWith(f+sep));
  }
  const inputs=[];
  for(const name of readdirSync(folder)){
    if(name==='incoming')continue;
    assert(!view&&(name==='queries.ndjson'||name==='answer.ndjson'));
    const path=join(folder,name);owned(path,false);inputs.push(path);
  }
  for(const name of readdirSync(incoming)){
    assert(/^(?:headers|accounts|part-[0-9]{1,4})\.ndjson$/.test(name));
    owned(join(incoming,name),false);
  }
  const mounts=[...runtimeFiles,...(view?viewFiles:[]),node,launcher,runtime,src,join(venv,'lib'),join(venv,'pyvenv.cfg'),
    '/usr/lib/x86_64-linux-gnu','/usr/lib64'];
  const args=['--unshare-user','--unshare-net','--unshare-pid','--unshare-ipc','--unshare-uts',
    '--die-with-parent','--new-session','--cap-drop','ALL','--clearenv',
    '--setenv','CAW_EELS_PYTHON',exe,'--setenv','CAW_EELS_SOURCE',src,
    '--ro-bind','/usr/lib/x86_64-linux-gnu','/lib/x86_64-linux-gnu',
    '--ro-bind','/usr/lib64','/lib64','--proc','/proc','--dev','/dev','--tmpfs','/tmp',
    ...mounts.flatMap(path=>['--ro-bind',path,path]),'--symlink',realpathSync(exe),exe,
    view?'--ro-bind':'--bind',folder,folder,'--ro-bind',incoming,incoming,...inputs.flatMap(path=>['--ro-bind',path,path]),
    '--remount-ro','/','--chdir',folder,node];
  const probe=[
    'const fs=require("node:fs"),ok=require("node:assert/strict");',
    'for(const path of process.argv.slice(1))ok(!fs.existsSync(path));',
    'ok.deepEqual(fs.readFileSync("/proc/self/net/dev","utf8").trim().split("\\n").slice(2).map(l=>l.split(":")[0].trim()),["lo"]);',
    'ok.throws(()=>fs.openSync("incoming/.probe","wx"),{code:"EROFS"});',
    view?'ok.throws(()=>fs.openSync(".probe","wx"),{code:"EROFS"});':''
  ].join('');
  const check=spawnSync(launcher,[...args,'--eval',probe,here('results/first.json'),
    here('check-proof-repair.mjs'),here('check-restart.mjs'),here(view?'check-rebuild.mjs':'../logbook/inventory.mjs'),here('../logbook/example/proofs.ndjson')],
    {env:{},timeout:15000});
  assert(!check.error&&!check.signal&&check.status===0);
  return [launcher,[...args,program,'--isolated',mode,folder,p,n,tip,binding]];
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    const personal=args[0]==='--trial-name';
    assert(!personal||(!process.stdout.isTTY&&!process.stdin.isTTY));
    const input=personal?Buffer.from(selection()+'\n'):undefined;
    const proc=spawnSync(...limited(args),{env:{},input,timeout:225000,maxBuffer:personal?8<<20:2<<20});
    assert(!proc.error&&!proc.signal);
    if(proc.status===2&&!proc.stdout.length&&/^INCOMPLETE\./.test(proc.stderr)){
      console.error('INCOMPLETE. The restricted reader refused the request.');
      process.exitCode=2;
    }else{
      assert(proc.status===0);
      const report=JSON.parse(proc.stdout);
      report.outerReaderIsolated=true;
      privateResult(report);
    }
  }catch{
    console.error('INCOMPLETE. Restricted runtime or job unavailable. No refusal established.');
    process.exitCode=3;
  }
}
