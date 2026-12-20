// For the invented rehearsal. Give read/plan workers the supported code files
// and a clean private receiving directory only. No permission to load the
// producer, reference answers, contract source, accounts or private inputs.
// This is a test boundary for trusted code, not an OS sandbox.
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
import {realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../../../../../',import.meta.url));
const modules=[
  "public/bounded-json.mjs",
  "reference/ethereum-state-proof.mjs",
  "reference/keccak256.mjs",
  "release/sepolia/observer/headers.mjs",
  "release/sepolia/observer/transport.mjs",
  "release/sepolia/replay/block-range/logbook/acquire.mjs",
  "release/sepolia/replay/block-range/logbook/activity.mjs",
  "release/sepolia/replay/block-range/logbook/adopt.mjs",
  "release/sepolia/replay/block-range/logbook/fragments.mjs",
  "release/sepolia/replay/block-range/logbook/gather.mjs",
  "release/sepolia/replay/block-range/logbook/individual.mjs",
  "release/sepolia/replay/block-range/logbook/inventory.mjs",
  "release/sepolia/replay/block-range/logbook/ledger.mjs",
  "release/sepolia/replay/block-range/logbook/private-files.mjs",
  "release/sepolia/replay/block-range/logbook/receipts.mjs",
  "release/sepolia/replay/block-range/logbook/reconcile.mjs",
  "release/sepolia/replay/block-range/logbook/recover.mjs",
  "release/sepolia/replay/block-range/logbook/retain.mjs",
  "release/sepolia/replay/block-range/logbook/rewards.mjs",
  "release/sepolia/replay/block-range/logbook/window.mjs",
  "release/sepolia/replay/block-range/state/account.mjs",
  "release/sepolia/replay/block-range/state/combine.mjs",
  "release/sepolia/replay/block-range/state/pieces.mjs",
  "release/sepolia/replay/block-range/state/plan.mjs",
  "release/sepolia/replay/block-range/state/read.mjs",
  "release/sepolia/replay/block-range/state/refill-scope.mjs",
  "release/sepolia/replay/block-range/state/refill.mjs",
  "release/sepolia/replay/block-range/state/state.mjs",
  "release/sepolia/replay/block-range/state/trie.mjs",
  "release/sepolia/replay/fragments/store.mjs"
];
const code=modules.map(p=>{
  const path=resolve(root,p);
  assert(path.startsWith(root)&&realpathSync(path)===path&&path.endsWith('.mjs'));
  return '--allow-fs-read='+path;
});

export function permit(cwd,args){
  assert.equal(realpathSync(cwd),cwd);
  assert(!cwd.startsWith(root)&&!root.startsWith(cwd+sep));
  // Node 24 disallows fsync under --permission. The installing worker
  // must flush its files. Never weaken the storage checks for a fixture.
  if(args[1]==='--join'){
    assert(['/fragments.mjs','/window.mjs'].some(n=>args[0].endsWith(n)));
    return args;
  }
  assert(args[0]==='--eval'||['--read','--plan','--headers'].includes(args[1]));
  return ['--permission',...code,'--allow-fs-read='+cwd,...args];
}

export function denied(cwd){
  const producer=fileURLToPath(new URL('./window-fixture.mjs',import.meta.url));
  const query=[
    'const f=require("node:fs");',
    'if(process.permission.has("fs.write",process.cwd()))process.exit(3);',
    'if(process.permission.has("child"))process.exit(4);',
    'try{f.readFileSync(process.argv[1]);process.exit(5)}catch(e){if(e.code!=="ERR_ACCESS_DENIED")throw e;}'
  ].join('');
  const proc=spawnSync(process.execPath,permit(cwd,['--eval',query,producer]),{cwd,env:{},timeout:10000});
  assert(!proc.error&&!proc.signal&&proc.status===0);
  return modules.length;
}

// Optional second boundary for the exercise, including fsync-capable installers.
// Linux x64, Debian multiarch layout. The parent has no privileged helpers.
// Expose the SAME source files as the selection allowlist, no checkout tree,
// fixture module, environment, host network interface or sibling archive.
function limited(cwd,args,writing){
  assert(process.platform==='linux'&&process.arch==='x64');
  assert(process.getuid()!==0);
  assert(realpathSync(cwd)===cwd&&!cwd.startsWith(root)&&!root.startsWith(cwd+sep));
  const exe=realpathSync(process.execPath);
  const mounts=modules.flatMap(p=>['--ro-bind',resolve(root,p),resolve(root,p)]);
  return ['/usr/bin/bwrap',[
    '--unshare-user','--unshare-net','--unshare-pid','--unshare-ipc','--unshare-uts',
    '--die-with-parent','--new-session','--cap-drop','ALL','--clearenv',
    '--ro-bind','/usr/lib/x86_64-linux-gnu','/lib/x86_64-linux-gnu',
    '--ro-bind','/usr/lib64','/lib64','--ro-bind',exe,'/bin/node',
    '--proc','/proc','--dev','/dev',...mounts,writing?'--bind':'--ro-bind',cwd,cwd,
    '--remount-ro','/','--chdir',cwd,'/bin/node',...args
  ]];
}
export function command(cwd,args,isolate){
  const argv=permit(cwd,args);
  return isolate?limited(cwd,argv,args[1]==='--join'):[process.execPath,argv];
}

export function isolatedChecks(cwd){
  // Check the OS view without the extra Node read restrictions. The probes
  // run only inside the temporary receiver, once for each access mode.
  const producer=fileURLToPath(new URL('./window-fixture.mjs',import.meta.url));
  const probe=[
    'const fs=require("node:fs"),assert=require("node:assert/strict");',
    'assert.equal(process.getuid(),+process.argv[1]);',
    'assert.throws(()=>fs.readFileSync(process.argv[2]),{code:"ENOENT"});',
    'assert(fs.readFileSync(process.argv[3]).length>0);',
    'assert.throws(()=>fs.openSync(process.argv[3],"r+"),{code:"EROFS"});',
    'const net=fs.readFileSync("/proc/self/net/dev","utf8").split("\\n").slice(2).filter(Boolean);',
    'assert(net.length===1&&net[0].trim().startsWith("lo:"));',
    'const f=".write-check";',
    'if(process.argv[4]==="yes"){',
    'const fd=fs.openSync(f,"wx",0o600);fs.fsyncSync(fd);fs.closeSync(fd);fs.unlinkSync(f);',
    '}else assert.throws(()=>fs.openSync(f,"wx",0o600),{code:"EROFS"});'
  ].join('');
  for(const writing of [true,false]){
    const [executable,argv]=limited(cwd,[
      '--eval',probe,String(process.getuid()),producer,resolve(root,modules[0]),writing?'yes':'no'
    ],writing);
    const proc=spawnSync(executable,argv,{env:{},cwd,timeout:10000});
    assert(!proc.error&&!proc.signal&&proc.status===0,'Linux isolation unavailable or incomplete');
  }
}
