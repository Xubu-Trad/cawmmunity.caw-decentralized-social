// Use #85's measured parent inputs and #96's read-only account views.
// The original restore driver, Geth implementation and Python sources stay intact.
import {join,resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {cwd,offline} from '../onboard/source.mjs';
import {sha} from '../diverse/engines.mjs';

const opts={cwd,env:offline(),timeout:240000,maxBuffer:2**20,stdio:['ignore','pipe','pipe']};
export function instrument(dir,sourceDir){
  const positions=new URL('../portable-inputs/positions.go',import.meta.url);
  assert.equal(sha(readFileSync(positions)),'a4dbbbeb69fc138061f0c8cf0baa8e35058fb090c3cbb7a3798aa7efeb6582e4');
  const reader=readFileSync(join(cwd,'../independent/restore.go'));
  assert.equal(sha(reader),'c04d830e3f2ce54a60644365a0f8e5587a28a2bf8ec707a859fb14f63348cbde');
  // Only adapt our local replay driver. No overlay or edits to the Go module.
  let source=reader.toString('utf8');
  const change=(before,after)=>{
    assert.equal(source.split(before).length,2,'reconcile driver');
    source=source.replace(before,()=>after);
  };
  change('s, err := state.New(w.Root(), state.NewDatabase(tree, state.NewCodeDB(db)))',`parent, err := checkedParent(dir, w.Headers[0], &header)
	if err != nil { return err }
	if parent.Root != w.Root() { return errors.New("parent state") }
	view, err := state.New(parent.Root, state.NewDatabase(tree, state.NewCodeDB(db)))
	if err != nil { return err }
	obs := observations{Before: accounts(view, header.Number.Uint64())}
	if err = view.Error(); err != nil { return err }
	s, err := state.New(parent.Root, state.NewDatabase(tree, state.NewCodeDB(db)))`);
  change('config := vm.Config{DisableParallelExecution: true}',
    'config := vm.Config{DisableParallelExecution: true, Tracer: obs.hooks()}');
  change('return write(dir, "receipts", r)',`if err := write(dir, "receipts", r); err != nil { return err }
	if err := obs.finish(s, &header, result.GasUsed, len(txs)); err != nil { return err }
    root, err := s.Commit(cfg.Rules(header.Number, true, header.Time), header.Number.Uint64())
    if err != nil || root != header.Root { return errors.New("committed state root") }
    return extractViews(dir, state.NewDatabase(tree, state.NewCodeDB(db)), parent.Root, root)`);
  const files=[
    ['main.go',source],['obs.go',readFileSync(join(sourceDir,'observer.go'))],
    ['positions.go',readFileSync(positions)],['proofs.go',readFileSync(new URL('proofs.go',import.meta.url))]
  ].map(([name,data])=>{
    writeFileSync(join(dir,name),data,{flag:'wx',mode:0o600});
    return join(dir,name);
  });
  const bin=join(dir,'linked');
  execFileSync('go',['build','-mod=readonly','-o',bin,...files],opts);
  return {
    run(folder,hash){
      return JSON.parse(execFileSync(bin,[folder,hash],opts));
    },
    refuse(folder,hash,why){
      const p=spawnSync(bin,[folder,hash],opts);
      assert.ifError(p.error);
      assert.equal(p.signal,null);
      assert.equal(p.status,1);
      assert.equal(p.stdout.length,0);
      assert.match(p.stderr.toString(),why);
    }
  };
}

export function views(input,dir){
  const script=fileURLToPath(new URL('access.py',import.meta.url));
  const data=execFileSync(resolve(process.env.CAW_EELS_PYTHON),['-B','-P',script],{
    input,timeout:480000,maxBuffer:4*1048576,stdio:['pipe','pipe','pipe'],cwd:dir,
    env:{LANG:'C',LC_ALL:'C',HOME:dir,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(process.env.CAW_EELS_SOURCE)}});
  return JSON.parse(data);
}
