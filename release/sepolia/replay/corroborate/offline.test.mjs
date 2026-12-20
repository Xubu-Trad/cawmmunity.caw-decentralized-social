import assert from 'node:assert/strict';
import {test} from 'node:test';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempDisposableSync,existsSync} from 'node:fs';
import {selection,run} from './offline.mjs';

const known='0xb06ed9b7f9950036a9bcb2276aef3921d53a0498228dc14c9d1609a32dc68211';
test('the historical exercise requires a full external matching starting root',()=>{
  for(const v of [null,'','0x','0x'+'00'.repeat(32),known.substring(2),known.toUpperCase()]){
    assert.throws(()=>selection(v,'/packet','/work'),/outside starting/);
  }
  const s=selection(known,'/packet','/work');
  assert.deepEqual(s.head.slice(0,2),['verify','tenderly']);
  assert.equal(s.head.length,17);
  assert(!s.head[2].includes('/packet/'));
  assert(s.head[3].endsWith(':/work/joined'));
  assert.equal(s.tail.length,4);
});
test('a mismatched root is refused before writes and before any network attempt',async()=>{
  const d=mkdtempDisposableSync(join(tmpdir(),'caw-transport-'));
  try{
    const target=join(d.path,'fresh');
    await assert.rejects(run(['--rebuild',join(d.path,'data'),target,'0x'+'00'.repeat(32)]),
      /outside starting/);
    assert.equal(existsSync(target),false);
  }finally{d.remove()}
});
test('no URL, clock override, path reuse or caller-provided executable',async()=>{
  await assert.rejects(run(['--online','/x','/w',known]),/arguments/);
  await assert.rejects(run(['--verify','/x','/w',known,'/reader']),/arguments/);
  await assert.rejects(run(['--rebuild','/x','/w',known,'custom-time']),/arguments/);
  await assert.rejects(run(['--rebuild','/x','/x/a',known]),/separate/);
  await assert.rejects(run(['--rebuild','/x','/x',known]),/separate/);
});
