// Local command tests with a simulated clock. No custody or UTC evidence.
import assert from 'node:assert/strict';
import test from 'node:test';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempDisposableSync,readFileSync,existsSync,writeFileSync} from 'node:fs';
import {bytes,fingerprint} from './parent-line.mjs';
import {note} from './standing-note.mjs';
import {example} from './standing-fixture.mjs';

test('a holder must reopen earlier files and cannot overwrite a missing or rejected observation',t=>{
  assert.equal(process.platform,'linux');
  assert.ok(Object.values(networkInterfaces()).flat().every(x=>x.internal));
  const box=mkdtempDisposableSync(join(tmpdir(),'standing-'));
  const save=(file,v)=>{
    const path=join(box.path,file),raw=bytes(v);
    writeFileSync(path,raw,{mode:0o600,flag:'wx'});
    return [path,fingerprint(raw)];
  };
  const {input:{origin,before,after,first,complete}}=example();
  let at=origin.received;
  t.mock.method(Date,'now',()=>at*1000);
  try{
    const run=(args,expected)=>{
      const path=join(box.path,args[0]);
      assert.throws(()=>note([...args.slice(0,2),'0'.repeat(64),...args.slice(3),path]));
      assert.equal(existsSync(path),false);
      const receipt=note([...args,path]);
      assert.equal(receipt.received,at);
      assert.equal(receipt.readersAgree,false);
      assert.equal(receipt.sha256,fingerprint(bytes(expected)));
      assert.equal(receipt.sha256,fingerprint(readFileSync(path)));
      assert.throws(()=>note([...args,path]));
      return [path,receipt.sha256];
    };
    const {peer,prior,state}=origin;
    const retained=run(['begin',...save('ref',peer),...save('start',prior),'2',
      String(peer.slot),peer.root,state],origin);
    at=before.received;
    const proof=row=>({frame:row.frame,transitions:row.transitions});
    const middle=run(['before',...retained,...save('first',first),...save('one',proof(before))],before);
    at=after.received;
    const tail=['after',...retained,...middle,...save('full',complete),...save('two',proof(after))];
    const a=save('a',after.history.left),b=save('b',after.history.right);
    assert.throws(()=>note([...tail,...a,...a,join(box.path,'same')]));
    assert.throws(()=>note([...tail,...a,join(box.path,'missing')]));
    assert.throws(()=>note([...tail,...b,...a,join(box.path,'switched')]));
    run([...tail,...a,...b],after);
  }finally{box.remove()}
});
