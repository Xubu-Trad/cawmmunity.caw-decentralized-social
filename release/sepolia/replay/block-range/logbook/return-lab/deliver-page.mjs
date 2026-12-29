// Linux developer rehearsal, single writer, new private output on a local
// filesystem. The frozen reader can write only inside the staging mount.
// A failed reader can leave a complete-looking file there. Never offer it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const {O_RDONLY,O_DIRECTORY,O_NOFOLLOW}=fs.constants;
const same=(path,s)=>{
  const t=fs.lstatSync(path,{throwIfNoEntry:false});
  return t&&s&&s.dev===t.dev&&s.ino===t.ino;
};
function privateDirectory(dir){
  const t=fs.lstatSync(dir);
  assert.equal(fs.realpathSync(dir),dir);
  assert(t.isDirectory()&&t.uid===process.getuid()&&(t.mode&0o777)===0o700);
  assert.deepEqual(fs.readdirSync(dir),[]);
  return t;
}
function alone(dir,name){
  assert.deepEqual(fs.readdirSync(dir),[name]);
  const t=fs.lstatSync(join(dir,name));
  assert(t.isFile()&&t.nlink===1&&t.uid===process.getuid()&&(t.mode&0o777)===0o600);
  assert(t.size>0&&t.size<=64*1024*1024);
  return t;
}
function flushDirectory(dir){
  const fd=fs.openSync(dir,O_RDONLY|O_DIRECTORY|O_NOFOLLOW);
  try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
}
function bytes(path,s){
  const fd=fs.openSync(path,O_RDONLY|O_NOFOLLOW);
  try{
    const t=fs.fstatSync(fd);
    assert(t.dev===s.dev&&t.ino===s.ino&&t.size===s.size&&t.nlink===1);
    const data=fs.readFileSync(fd);
    assert.equal(data.length,t.size);
    return data;
  }finally{fs.closeSync(fd)}
}

// Synchronous callbacks. write() must observe a successful child exit and
// validate its summary. inspect() checks the returned page and returns its
// digest. Nothing is promoted if either callback throws or returns early.
export function deliverPage(dir,write,inspect){
  assert.equal(process.platform,'linux');
  const parent=privateDirectory(dir);
  const stage=fs.mkdtempSync(join(dir,'.checking-'));
  const marker=privateDirectory(stage);
  const file=join(stage,'pending'),ready=join(dir,'read.html');
  let inode,linked=false;
  try{
    assert.equal(write(stage),true);
    assert(same(dir,parent)&&same(stage,marker));
    inode=alone(stage,'pending');
    const data=bytes(file,inode);
    const digest=createHash('sha256').update(data).digest('hex');
    assert.equal(inspect(data.toString('utf8')),digest);
    assert(same(dir,parent)&&same(stage,marker)&&same(file,inode));
    // A hard link fails if the destination has appeared. Never replace it.
    fs.linkSync(file,ready);
    linked=true;
    fs.unlinkSync(file);
    fs.rmdirSync(stage);
    flushDirectory(dir);
    assert(same(dir,parent)&&same(ready,inode));
    const reopened=bytes(ready,alone(dir,'read.html'));
    assert(reopened.equals(data));
    return {digest,bytes:reopened};
  }catch{
    // Only roll back our own link. Leave private scratch to the enclosing
    // disposable test, including any failed writes or unfamiliar entries.
    if(linked&&same(dir,parent)&&same(ready,inode)){
      fs.unlinkSync(ready);
      flushDirectory(dir);
    }
    throw Error('INCOMPLETE. Do not use output from a failed run.');
  }
}
