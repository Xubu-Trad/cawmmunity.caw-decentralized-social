// Test the producer boundary without running the full detached replay for
// every negative case. The successful result comes from the separate exercise.
import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {mkdtempDisposableSync,readdirSync,lstatSync,readFileSync} from 'node:fs';
import {deliverExample,exampleLength,exampleDigest} from './save-example.mjs';

const empty=Buffer.alloc(0);
const clean={status:0,signal:null,stdout:Buffer.alloc(exampleLength,65),stderr:empty};
for(const [reason,change] of Object.entries({
  'nonzero exit with a full buffer':{status:2},
  'interrupted after output':{status:null,signal:'SIGKILL'},
  'timeout even with data':{error:new Error('timeout')},
  'unexpected diagnostics':{stderr:Buffer.from('warning')},
  'missing output':{stdout:null},
  'empty output':{stdout:empty},
  'short output':{stdout:Buffer.alloc(exampleLength-1)},
  'long output':{stdout:Buffer.alloc(exampleLength+1)},
  'wrong bytes of the right length':{}
})){
  test('no publication or staged page on '+reason,()=>{
    const tmp=mkdtempDisposableSync(join(tmpdir(),'saved-sample-'));
    try{
      assert.throws(()=>deliverExample(tmp.path,{...clean,...change}));
      assert.deepEqual(readdirSync(tmp.path),[]);
    }finally{tmp.remove()}
  });
}

// Optional second pass after the isolated run. Equal bytes must not mask
// a bad exit status. Only the already-published fictional fixture is allowed.
if(process.argv.length>2){
  assert.equal(process.argv.length,3);
  const page=process.argv[2];
  const st=lstatSync(page);
  assert(st.isFile()&&st.size===exampleLength&&st.nlink===1);
  const stdout=readFileSync(page);
  assert.equal(createHash('sha256').update(stdout).digest('hex'),exampleDigest);
  const valid={...clean,stdout};
  for(const [reason,change] of Object.entries({
    'nonzero exit':{status:1},
    'signal':{signal:'SIGKILL',status:null},
    'timeout':{error:new Error('timeout')},
    'unexpected diagnostics':{stderr:Buffer.from('warning')}
  })){
    test('even the exact fictional page cannot override '+reason,()=>{
      const tmp=mkdtempDisposableSync(join(tmpdir(),'check-exit-'));
      try{
        assert.throws(()=>deliverExample(tmp.path,{...valid,...change}));
        assert.deepEqual(readdirSync(tmp.path),[]);
      }finally{tmp.remove()}
    });
  }
  test('positive control for the same bytes, never replace an existing page',()=>{
    const tmp=mkdtempDisposableSync(join(tmpdir(),'check-exit-'));
    try{
      deliverExample(tmp.path,valid);
      const saved=join(tmp.path,'read.html');
      const before=lstatSync(saved);
      assert.equal(before.mode&0o777,0o600);
      assert.equal(before.nlink,1);
      assert.throws(()=>deliverExample(tmp.path,valid));
      assert.deepEqual(readdirSync(tmp.path),['read.html']);
      assert.equal(lstatSync(saved).ino,before.ino);
      assert(readFileSync(saved).equals(stdout));
    }finally{tmp.remove()}
  });
}
