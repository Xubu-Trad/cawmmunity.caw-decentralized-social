// Optional Linux control on invented files only. No personal input path.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempDisposableSync,existsSync} from 'node:fs';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {generate} from './segment-control.mjs';
import {run} from './segment-files.mjs';
import {one,put,bytes,names} from './range-reader.mjs';

export function losses(){
  process.umask(0o077);
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(x=>x.internal));
  const temp=mkdtempDisposableSync(join(tmpdir(),'segment-loss-'));
  const base=temp.path,path=n=>join(base,n);
  const heights=['11','12','15','16','17'];
  const dir=p=>{mkdirSync(p,{mode:0o700});return p};
  try{
    const store=path('raw'),record=path('record'),outside=path('outside'),page=path('page');
    const pre=[heights.join(','),path('points'),path('latest')];
    generate([base,'a']);
    const a=run(['retain',...pre,store,record]);
    assert.equal(a.matchedOriginal,false);
    put(outside,Buffer.from(bytes(one(record,8192))+'\n'));
    const op=(copy,prior=outside)=>['page',...pre,copy,record,prior,page];
    let refused=0;
    function stops(args,reason){
      assert.throws(()=>run(args),reason);
      assert.equal(existsSync(page),false);
      refused++;
    }
    for(const n of heights)for(const file of names){
      const copy=dir(path('lost-'+refused));
      for(const h of heights){
        const output=dir(join(copy,h));
        for(const name of names){
          if(n===h&&name===file)continue;
          put(join(output,name),one(join(store,h,name),8<<20));
        }
      }
      stops(op(copy),/five ordinary files/);
    }
    const wrong=path('wrong');
    put(wrong,Buffer.from('b'.repeat(64)+'\n'));
    stops(op(store,wrong),/record mismatch/);
    stops(['page',pre[0],pre[1],wrong,store,record,outside,page],/outside tip/);
    stops(['page',pre[0],pre[1],pre[1],store,record,outside,page],/separate objects/);
    const after=run(['check',...pre,store,record,outside]);
    assert.equal(after.matchedOriginal,true);
    assert.equal(after.through,17);
    assert.equal(after.receipts,24);
    assert.equal(refused,28);
    return {invented:true,refused,missingFiles:25,readableAfterControl:true,privatePagesWritten:0};
  }finally{temp.remove()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{assert.equal(process.argv.length,2);console.log(JSON.stringify(losses()))}
  catch{console.error('INCOMPLETE. Test only with the reviewed invented control.');process.exitCode=2}
}
