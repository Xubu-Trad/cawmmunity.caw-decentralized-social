// Linux, Node built-ins. Only temporary practice bytes are used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync, copyFileSync, linkSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync,
  unlinkSync, writeFileSync
} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, dirname, join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const tool = fileURLToPath(new URL('file-check.mjs', import.meta.url));
const names = [
  'ordinary/chain-id.json','ordinary/blocks.ndjson','ordinary/receipts.ndjson',
  'ordinary/proofs.ndjson','ordinary/slots.ndjson',
  'earlier/slots-20.ndjson','earlier/slots-21.ndjson','earlier/slots-23.ndjson',
  'earlier/slots-24.ndjson','earlier/slots-27.ndjson','earlier/slots-28.ndjson'
];
function area(t) {
  const parent = realpathSync(tmpdir());
  const p = mkdtempSync(join(parent, 'caw-file-check.ab'));
  const start = lstatSync(p);
  t.after(() => {
    const current = lstatSync(p);
    assert.equal(dirname(p), parent);
    assert.match(basename(p), /^caw-file-check\.ab[a-zA-Z0-9]{6}$/);
    assert.ok(current.isDirectory() && current.ino === start.ino && current.dev === start.dev);
    rmSync(p, {recursive:true});
  });
  return p;
}
function call(dir, ok, ...args) {
  const res = spawnSync(process.execPath,[tool,...args],{cwd:dir,encoding:'utf8',timeout:8000});
  assert.ifError(res.error);
  assert.equal(res.status,ok ? 0 : 2,res.stderr);
  assert.match(res.stdout,/cannot establish custody/);
  assert.ok(!res.stdout.includes(dir) && !res.stderr.includes(dir));
  if (ok) assert.equal(res.stderr,'');
  else {
    assert.match(res.stderr,/^STOP · /);
    assert.doesNotMatch(res.stdout,/match\.|Prepared|ready for/);
  }
  return ok ? res.stdout : res.stderr;
}
function make(t) {
  const p = area(t);
  const made = call(p,true,'make');
  const label = /Practice label: ([0-9a-f]{8})\n$/.exec(made)?.[1];
  assert.ok(label);
  return {p,label};
}
function snapshot(p) {
  return names.map(n => {
    const s = lstatSync(join(p,n));
    assert.equal(s.mode & 0o7777,0o600);
    assert.equal(s.nlink,1);
    return [s.ino,s.mtimeMs,readFileSync(join(p,n))];
  });
}
test('one source and two empty inboxes, independent regular copies, no writes on check',t => {
  const {p,label} = make(t);
  const original = snapshot(p);
  assert.equal(original[0][2].length,12);
  for (const [, ,b] of original.slice(1)) {
    assert.ok(b.length>80000 && b.length<120000);
    assert.match(b.toString(),/夜 · CAW · تمرین/);
  }
  for (const dir of [p, area(t), area(t)]) {
    if (dir!==p) {
      call(dir,true,'inbox');
      assert.equal(readdirSync(join(dir,'ordinary')).length,0);
      assert.equal(readdirSync(join(dir,'earlier')).length,0);
      call(dir,false,'check',label);
      for (const file of names) copyFileSync(join(p,file),join(dir,file));
    }
    const before = snapshot(dir);
    assert.match(call(dir,true,'check',label),/11\/11 names and contents match/);
    call(dir,false,'make');
    call(dir,false,'inbox');
    assert.deepEqual(snapshot(dir),before);
    if (dir!==p) assert.notEqual(original[0][0],before[0][0]);
  }
  assert.deepEqual(snapshot(p),original);
});
test('a label from a different set fails even if all eleven names exist',t => {
  const {p,label} = make(t);
  const other = (label[0]==='0'?'1':'0') + label.slice(1);
  const msg = call(p,false,'check',other);
  assert.match(msg,/chain-id\.json.*bytes differ/);
  assert.ok(!msg.includes(label) && !msg.includes(other));
});
test('wrong arguments, paths and invalid labels fail before writing',t => {
  const dir = area(t);
  for (const args of [[],['check'],['check','ABCD1234'],['check','01234567\n'],['check','1234567'],['check','../work'],['make','/tmp'],['inbox','/tmp'],['status']]) {
    call(dir,false,...args);
  }
  assert.deepEqual(readdirSync(dir),[]);
  const sub = join(dir,'ordinary');
  mkdirSync(sub,{mode:0o700});
  call(sub,false,'make');
  call(dir,false,'make');
  assert.deepEqual(readdirSync(sub),[]);
});
test('all eleven bytestrings are checked, even when a change keeps the length',t => {
  const {p,label} = make(t);
  for (const file of names) {
    const path=join(p,file), bytes=readFileSync(path);
    const edit=Buffer.from(bytes);
    edit[edit.length-2]^=1;
    writeFileSync(path,edit);
    assert.ok(call(p,false,'check',label).includes(file+' — bytes differ'));
    writeFileSync(path,bytes);
  }
  call(p,true,'check',label);
});
test('changed line endings, missing newline, large replacement and reordered rows',t => {
  const {p,label} = make(t), path=join(p,names[4]);
  const text=readFileSync(path,'utf8');
  const reversed=text.trimEnd().split('\n').reverse().join('\n')+'\n';
  for (const value of [text.replaceAll('\n','\r\n'),text.slice(0,-1),'a'.repeat(1500000),reversed]) {
    writeFileSync(path,value);
    assert.match(call(p,false,'check',label),/length differs|bytes differ/);
  }
});
test('two same-length slots exchanged',t => {
  const {p,label}=make(t);
  const a=join(p,names[5]), b=join(p,names[6]);
  const first=readFileSync(a),second=readFileSync(b);
  assert.equal(first.length,second.length);
  writeFileSync(a,second);
  writeFileSync(b,first);
  assert.match(call(p,false,'check',label),/slots-20.ndjson.*bytes differ/);
});
test('suffixes, case changes, unrecognized names, missing supplement',t => {
  const {p,label}=make(t), f=join(p,names.at(-1));
  for (const extra of [p,join(p,'earlier'),join(p,'ordinary')]) {
    const hidden=join(extra,'private-contact');
    writeFileSync(hidden,'do not print me');
    assert.doesNotMatch(call(p,false,'check',label),/private-contact|do not print me/);
    unlinkSync(hidden);
  }
  for (const after of [f+'.txt', f+'.1',f.replace('slots','Slots')]) {
    renameSync(f,after);
    assert.match(call(p,false,'check',label),/missing or renamed slots-28/);
    renameSync(after,f);
  }
  unlinkSync(f);
  call(p,false,'check',label);
});
test('overbroad permissions on root, either folder and files',t => {
  const {p,label}=make(t);
  for (const file of ['','ordinary','earlier',names[0],names.at(-1)]) {
    const path=join(p,file),mode=lstatSync(path).mode & 0o777;
    chmodSync(path,mode | 0o040);
    call(p,false,'check',label);
    chmodSync(path,mode);
  }
  call(p,true,'check',label);
});
test('no hard links, symbolic links, directories or named pipes in place of files',t => {
  const {p,label}=make(t), other=area(t);
  const f=join(p,names[1]), copy=join(other,'private-copy');
  renameSync(f,copy);
  for (const link of [linkSync,symlinkSync]) {
    link(copy,f);
    assert.match(call(p,false,'check',label),/single regular files/);
    unlinkSync(f);
  }
  assert.equal(spawnSync('mkfifo',['-m','600',f]).status,0);
  call(p,false,'check',label);
  unlinkSync(f);
  mkdirSync(f,{mode:0o700});
  call(p,false,'check',label);
});
test('no symbolic link to an otherwise valid folder',t => {
  const {p,label}=make(t), other=area(t);
  const old=join(p,'earlier'), copy=join(other,'supplement');
  renameSync(old,copy);
  symlinkSync(copy,old);
  assert.match(call(p,false,'check',label),/private folders/);
});
