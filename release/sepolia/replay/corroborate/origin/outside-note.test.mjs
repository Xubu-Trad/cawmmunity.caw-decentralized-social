// Local file-format controls with an invented clock. No network service.
import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {networkInterfaces,tmpdir} from 'node:os';
import {mkdtempDisposableSync,readFileSync,existsSync,writeFileSync} from 'node:fs';
import {tree} from '../../beacon/header.mjs';
import {bytes,fingerprint,stamp} from './parent-line.mjs';
import {note} from './outside-note.mjs';

const id=x=>fingerprint(bytes(x));
const slot=1450*8192,word=n=>'0x'+id(n);
test('offline operator saves each step once and cannot substitute a local file for the separate readback',t=>{
  assert.equal(process.platform,'linux');
  assert.ok(Object.values(networkInterfaces()).flat().every(x=>x.internal));
  const box=mkdtempDisposableSync(join(tmpdir(),'outside-start-'));
  const path=name=>join(box.path,name);
  const time=stamp(slot);
  let now=time-120;
  t.mock.method(Date,'now',()=>now*1000);
  try{
    const args=['begin','continuing-client','5',id(1),id(2),id(3),path('sealed')];
    const start=note(args);
    assert.equal(start.rows,0);
    assert.equal(start.sha256,fingerprint(readFileSync(path('sealed'))));
    assert.throws(()=>note(args));
    let held=path('sealed'),pin=start.sha256;
    for(let i=0;i<6;i++){
      const n=slot+32*i;
      const message={slot:String(n),proposer_index:'8',parent_root:word(i+50),
        state_root:word(i+60),body_root:word(i+70)};
      const root=tree(message);
      const response=bytes({execution_optimistic:false,finalized:true,
        data:{canonical:true,root,header:{message,signature:'0x'+'00'.repeat(96)}}});
      const file=path('header-'+i),next=path('local-'+i);
      writeFileSync(file,response,{mode:0o600,flag:'wx'});
      const add=['keep',held,pin,file,fingerprint(response),id(i+80),String(n),root,message.state_root,next];
      now=stamp(n)+810;
      for(const [j,value] of [[2,id('stale')],[4,id('changed')],[5,pin],[6,String(n+1)],
        [7,word(100)],[8,word(101)]]){
        assert.throws(()=>note(add.with(j,value)));
        assert.equal(existsSync(next),false);
      }
      const reading=note(add);
      assert.equal(reading.rows,i+1);
      assert.equal(reading.sha256,fingerprint(readFileSync(next)));
      assert.equal(reading.initialTrustEstablished,false);
      assert.equal(reading.independentCustody,false);
      assert.throws(()=>note(add));
      pin=reading.sha256;held=next;
    }
  }finally{box.remove()}
});
