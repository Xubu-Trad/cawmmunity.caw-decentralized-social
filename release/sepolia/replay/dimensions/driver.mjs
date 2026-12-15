import {join,resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {cwd,offline} from '../onboard/source.mjs';
import {sha} from '../diverse/engines.mjs';

const opts={cwd,env:offline(),timeout:240000,maxBuffer:1048576,stdio:['ignore','pipe','pipe']};
export function drivers(dir){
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
	return obs.finish(s, &header, result.GasUsed, len(txs))`);
  const main=join(dir,'driver.go'),obs=join(dir,'obs.go');
  writeFileSync(main,source,{flag:'wx'});
  writeFileSync(obs,readFileSync(new URL('observer.go',import.meta.url)),{flag:'wx'});
  const original=join(dir,'standard'),traced=join(dir,'traced'),roots=join(dir,'roots');
  for(const [out,...files] of [[original,'../independent/restore.go'],[traced,main,obs],[roots,'../independent/roots.go']])
    execFileSync('go',['build','-mod=readonly','-o',out,...files],opts);
  return {
    run(folder,hash,observe){
      return execFileSync(observe?traced:original,[folder,hash],opts);
    },
    commitments(folder,hash){
      return JSON.parse(execFileSync(roots,[folder,hash],opts));
    },
    refuse(folder,hash,why){
      const p=spawnSync(traced,[folder,hash],opts);
      assert.ifError(p.error);
      assert.equal(p.signal,null);
      assert.equal(p.status,1);
      assert.equal(p.stdout.length,0);
      assert.match(p.stderr.toString(),why);
    }
  };
}
export function python(input,work){
  const script=fileURLToPath(new URL('settlement.py',import.meta.url));
  const text=execFileSync(resolve(process.env.CAW_EELS_PYTHON),['-B','-P',script],{input,timeout:480000,
    maxBuffer:24*1048576,stdio:['pipe','pipe','pipe'],cwd:work,encoding:'utf8',
    env:{LANG:'C',LC_ALL:'C',HOME:work,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(process.env.CAW_EELS_SOURCE)}});
  const result=JSON.parse(text);
  assert.equal(JSON.stringify(result)+'\n',text);
  return result;
}
