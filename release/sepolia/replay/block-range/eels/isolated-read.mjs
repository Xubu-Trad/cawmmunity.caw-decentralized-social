// Optional Linux isolation for the local evidence exercises. All programs,
// interpreter, package and library paths must be trusted before starting.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=name=>fileURLToPath(new URL(name,import.meta.url));

export function worker(folder,isolated,main){
  assert(['receipt_gap.py','replay_slots.py','activity_reader.py','activity_probe.py','custody_execute.py'].includes(main));
  const custody=main==='custody_execute.py';
  const gap=custody||main==='receipt_gap.py'||main==='replay_slots.py';
  const exe=process.env.CAW_EELS_PYTHON,src=process.env.CAW_EELS_SOURCE;
  const entry=here(main);
  const boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")';
  const python=['-I','-B','-c',boot,src,entry];
  if(!isolated)return [exe,python];
  // Use the already reviewed virtual environment and its separate standalone
  // interpreter, without mounting the operator's project, reference or home.
  const runtime=dirname(dirname(realpathSync(exe))),venv=dirname(dirname(exe));
  const folders=[runtime,venv,src];
  for(const f of folders){
    assert(resolve(f)===f&&f.split('/').length>3&&realpathSync(f)===f);
    assert(!folder.startsWith(f+'/')&&!entry.startsWith(f+'/'));
  }
  assert(venv!==runtime&&dirname(exe)===join(venv,'bin'));
  const modules=['ordinary.py','independent.py','receipt_projection.py','receipt_gap.py'];
  if(custody)modules.push('replay_slots.py',main);
  if(!gap)modules.push('event_accounts.py','receipt_history.py','activity_reader.py');
  if(main==='activity_probe.py'||main==='replay_slots.py')modules.push(main);
  const data=custody?[join(folder,'blocks.ndjson'),join(folder,'proofs.ndjson')]:[folder];
  const allow=[runtime,join(venv,'lib'),join(venv,'pyvenv.cfg'),src,...modules.map(here)];
  if(gap)allow.push(here('../../../funded-build.json'));
  const args=['--unshare-user','--unshare-net','--unshare-pid','--unshare-ipc','--unshare-uts',
    '--die-with-parent','--new-session','--cap-drop','ALL','--clearenv',
    '--ro-bind','/usr/lib/x86_64-linux-gnu','/lib/x86_64-linux-gnu',
    '--ro-bind','/usr/lib64','/lib64','--proc','/proc','--dev','/dev',
    ...allow.flatMap(p=>['--ro-bind',p,p]),
    ...data.flatMap(p=>['--ro-bind',p,custody?join('/inputs',p.split('/').at(-1)):p]),
    '--symlink',realpathSync(exe),exe,'--remount-ro','/','--chdir',custody?'/inputs':folder,exe];
  const launcher='/usr/bin/bwrap';
  const probe=[
    'import os,sys',
    'assert not os.path.exists(sys.argv[1])',
    'assert not os.path.exists(sys.argv[2])',
    'assert os.statvfs(".").f_flag & os.ST_RDONLY',
    ...(custody?['assert sorted(os.listdir("."))==["blocks.ndjson","proofs.ndjson"]']:[]),
    'assert [r.split(":")[0].strip() for r in open("/proc/self/net/dev").readlines()[2:]]==["lo"]'
  ].join('\n');
  const check = spawnSync(launcher,[...args,'-I','-B','-c',probe,
    here('../logbook/fragments.mjs'),here('results/first.json')],{cwd:folder,env:{},timeout:15000});
  assert(!check.error&&!check.signal&&check.status===0,'restricted Python runtime unavailable');
  return [launcher,[...args,...python]];
}
