// Fictional data only. Simulate a failing writer with full bytes as well as
// errors in the handoff. The integration runner exercises the frozen writer.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {deliverPage} from './deliver-page.mjs';

const sample='<!doctype html><title>Invented</title>\n';
const digest=s=>createHash('sha256').update(s).digest('hex');
function fixture(t){
  const base=fs.mkdtempSync('/tmp/return-page-');
  t.after(()=>{
    assert(/^\/tmp\/return-page-[a-zA-Z0-9]{6}$/.test(base));
    assert.equal(fs.realpathSync(base),base);
    assert.equal(fs.lstatSync(base).uid,process.getuid());
    fs.rmSync(base,{recursive:true});
  });
  const dir=join(base,'display'),ready=join(dir,'read.html'),other=join(base,'other');
  fs.mkdirSync(dir,{mode:0o700});
  fs.writeFileSync(other,'preserve',{mode:0o600,flag:'wx'});
  return {dir,ready,other};
}
function write(dir){
  fs.writeFileSync(join(dir,'pending'),sample,{flag:'wx',mode:0o600,flush:true});
  return true;
}
function check(s){
  assert.equal(s,sample);
  return digest(s);
}
test('Only a complete checked page reaches the reader, and reopening matches',t=>{
  const {dir,ready}=fixture(t);
  const a=deliverPage(dir,folder=>{assert(!fs.existsSync(ready));return write(folder)},s=>{
    assert(!fs.existsSync(ready));return check(s);
  });
  assert.deepEqual(a,{digest:digest(sample),bytes:Buffer.from(sample)});
  assert.equal(fs.readFileSync(ready,'utf8'),sample);
  assert.equal(fs.lstatSync(ready).mode&0o777,0o600);
  assert.equal(fs.lstatSync(ready).nlink,1);
  assert.deepEqual(fs.readdirSync(dir),['read.html']);
  assert.throws(()=>deliverPage(dir,write,check));
  assert.equal(fs.readFileSync(ready,'utf8'),sample);
});
for(const [label,writer,inspect=check] of [
  ['empty output',()=>true],
  ['truncated output',p=>{fs.writeFileSync(join(p,'pending'),'part',{mode:0o600});return true}],
  ['failed exit after all bytes',p=>{write(p);return false}],
  ['missing acknowledgement',p=>{write(p)}],
  ['exception after write',p=>{write(p);throw Error()}],
  ['reader produced an additional file',p=>{write(p);fs.writeFileSync(join(p,'extra'),'');return true}],
  ['exposed permissions',p=>{write(p);fs.chmodSync(join(p,'pending'),0o644);return true}],
  ['symlink',(p,x)=>{fs.symlinkSync(x,join(p,'pending'));return true}],
  ['multiple links',(p,x)=>{fs.linkSync(x,join(p,'pending'));return true}],
  ['different digest',write,()=>digest('other')],
  ['invalid view',write,()=>{throw Error()}],
  ['empty content',p=>{fs.writeFileSync(join(p,'pending'),'',{mode:0o600});return true}],
  ['directory in place of page',p=>{fs.mkdirSync(join(p,'pending'));return true}]
]){
  test('Do not publish on '+label,t=>{
    const {dir,ready,other}=fixture(t);
    assert.throws(()=>deliverPage(dir,p=>writer(p,other),inspect),/INCOMPLETE/);
    assert.equal(fs.lstatSync(ready,{throwIfNoEntry:false}),undefined);
    assert.equal(fs.readFileSync(other,'utf8'),'preserve');
  });
}
test('A separate writer winning the final name keeps its file',t=>{
  const {dir,ready}=fixture(t);
  assert.throws(()=>deliverPage(dir,write,s=>{
    fs.writeFileSync(ready,'preserve',{flag:'wx',mode:0o600});
    return check(s);
  }),/INCOMPLETE/);
  assert.equal(fs.readFileSync(ready,'utf8'),'preserve');
});
test('Never enter a shared output directory',t=>{
  const {dir}=fixture(t);
  fs.chmodSync(dir,0o750);
  let entered=false;
  assert.throws(()=>deliverPage(dir,()=>{entered=true},check));
  assert(!entered);
});
test('Failing the enclosing directory sync withdraws this link only',t=>{
  const {dir,ready}=fixture(t);
  let failed=false;
  const origin=fs.fsyncSync;
  t.mock.method(fs,'fsyncSync',fd=>{
    if(!failed&&fs.fstatSync(fd).isDirectory()){
      assert(fs.existsSync(ready));
      failed=true;
      throw Error('test-only failure');
    }
    return origin(fd);
  });
  assert.throws(()=>deliverPage(dir,write,check),/INCOMPLETE/);
  assert(failed);
  assert(!fs.existsSync(ready));
});
test('A failed readback cannot pass on the earlier digest',t=>{
  const {dir,ready}=fixture(t);
  const origin=fs.readFileSync;
  let reads=0;
  t.mock.method(fs,'readFileSync',(...args)=>{
    if(typeof args[0]==='number'&&++reads===2)return Buffer.alloc(Buffer.byteLength(sample),65);
    return origin(...args);
  });
  assert.throws(()=>deliverPage(dir,write,check),/INCOMPLETE/);
  assert.equal(reads,2);assert(!fs.existsSync(ready));
});
test('An interrupted child never publishes a fully written provisional page',t=>{
  const {dir,ready}=fixture(t);
  // The child stops itself before acknowledging success. No other process,
  // filesystem or participant is interrupted.
  const child=spawnSync(process.execPath,['--input-type=module','-e',`
    import {writeFileSync} from 'node:fs';
    import {join} from 'node:path';
    import {deliverPage} from ${JSON.stringify(new URL('./deliver-page.mjs',import.meta.url).href)};
    deliverPage(process.argv[1],dir=>{
      writeFileSync(join(dir,'pending'),process.argv[2],{flag:'wx',mode:0o600,flush:true});
      process.exit(23);
    },()=>{throw Error()});
  `,dir,sample],{timeout:12000,env:{LANG:'C'},encoding:'utf8'});
  assert.equal(child.status,23);
  assert.equal(child.stderr+child.stdout,'');
  assert.equal(fs.lstatSync(ready,{throwIfNoEntry:false}),undefined);
  const leftovers=fs.readdirSync(dir);
  assert.equal(leftovers.length,1);
  assert.match(leftovers[0],/^\.checking-[A-Za-z0-9]{6}$/);
  assert.equal(fs.readFileSync(join(dir,leftovers[0],'pending'),'utf8'),sample);
  // A retry cannot silently adopt or overwrite an orphaned file.
  assert.throws(()=>deliverPage(dir,write,check));
  const spare=join(dir,'fresh');
  fs.mkdirSync(spare,{mode:0o700});
  assert.equal(deliverPage(spare,write,check).digest,digest(sample));
});
test('Changing the file after reading fails the final comparison',t=>{
  const {dir,ready}=fixture(t);
  let path;
  assert.throws(()=>deliverPage(dir,p=>{
    path=join(p,'pending');return write(p);
  },s=>{
    fs.writeFileSync(path,s.replace('Invented','Modified'));
    return digest(s);
  }),/INCOMPLETE/);
  assert.equal(fs.lstatSync(ready,{throwIfNoEntry:false}),undefined);
});
