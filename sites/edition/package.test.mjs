import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {unpack,recover} from './recover.mjs';

const packer=fileURLToPath(new URL('pack.py',import.meta.url));
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-unixfs-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const src=join(dir,'src');
  mkdirSync(src);
  const files={
    'entry.js':Buffer.concat([Buffer.alloc(2*262144,65),Buffer.from('x')]),
    'index.html':Buffer.from('<script src="./entry.js"></script>'),
    'vale.webp':Buffer.alloc(262145,78),
    'wallet.css':Buffer.alloc(262144,65)
  };
  for(const [name,bytes] of Object.entries(files))writeFileSync(join(src,name),bytes);
  const pack=name=>spawnSync('python3',['-B',packer,src,join(dir,name)],{encoding:'utf8'});
  const output=pack('build');
  assert.equal(output.status,0,output.stderr);
  const report=JSON.parse(output.stdout);
  const path=join(dir,'build','ledger.car');
  return {dir,src,files,path,pack,car:readFileSync(path),...report,original:files};
}

test('UnixFS release is reproducible with a partial last chunk, duplicate leaves and a boundary-sized file',t=>{
  const {original,dir,root,path,car,pack,blocks}=setup(t);
  const twin=pack('twin');
  assert.equal(twin.status,0,twin.stderr);
  assert.equal(root,JSON.parse(twin.stdout).root);
  assert.deepEqual(car,readFileSync(join(dir,'twin','ledger.car')));
  assert.equal(blocks,8); // 1 directory, 2 file nodes, 5 distinct raw chunks
  const dest=join(dir,'restored');
  const restored=recover(path,root,dest);
  assert.equal(restored.network,false);
  for(const [name,value] of Object.entries(original))
    assert.deepEqual(readFileSync(join(dest,name)),value);
  assert.throws(()=>recover(path,root,dest),{code:'EEXIST'});
});

test('requires an external root and validates the whole file before creating a destination',t=>{
  const {dir,root,path,car}=setup(t);
  const dest=join(dir,'none');
  assert.throws(()=>recover(path,'b'+'a'.repeat(58),dest),/root mismatch/);
  const changed=Buffer.from(car);
  changed[changed.length-1]^=1;
  const altered=join(dir,'other.car');
  writeFileSync(altered,changed);
  assert.throws(()=>recover(altered,root,dest),/block mismatch/);
  assert.equal(existsSync(dest),false);
  assert.throws(()=>unpack(car.subarray(0,-1),root),/Truncated/);
  assert.throws(()=>unpack(car.subarray(0,59),root),/Missing/);
  assert.throws(()=>unpack(Buffer.concat([car,car.subarray(59)]),root),/Duplicate/);
  assert.throws(()=>unpack(Buffer.concat([car,Buffer.from([128,0])]),root),/Non-minimal/);
});

test('export check rejects added files, missing assets, and a wallet submission API',t=>{
  const {src,pack}=setup(t);
  writeFileSync(join(src,'entry.js'),'eth_sendTransaction');
  assert.match(pack('writes').stderr,/unexpected capability/);
  writeFileSync(join(src,'private.txt'),'unrelated');
  assert.match(pack('extra').stderr,/four ledger assets/);
  rmSync(join(src,'private.txt'));
  rmSync(join(src,'wallet.css'));
  assert.match(pack('missing').stderr,/four ledger assets/);
});
