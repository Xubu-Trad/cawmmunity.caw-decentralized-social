// Shared only by the two local POSIX acquisition routines. The parent path
// must be private and trusted. Evidence inside it is always rechecked.
import {constants,openSync,closeSync,fsyncSync,writeFileSync,lstatSync,mkdirSync,
  linkSync,unlinkSync,readdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join,dirname,resolve} from 'node:path';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';

function syncDir(path){
  const fd=openSync(path,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
export function file(path){
  const s=lstatSync(path);
  need(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'private file');
  return input(path);
}
// Data is flushed before installing a directory entry. Linking cannot
// replace a prior entry. An interrupted install can leave an ignored
// staging file but can never expose a half-written canonical record.
export function install(dir,key,bytes){
  need(typeof key==='string'&&/^(?:\.scope|(?:account|receipts|header)-[0-9]{1,4}\.json|storage-[0-9a-f]{64}\.json|fragment-[0-9a-f]{64}\.ndjson)$/.test(key),'record name');
  need(bytes.length<=8388608,'record size');
  const dest=join(dir,key);
  if(lstatSync(dest,{throwIfNoEntry:false})){
    need(file(dest).equals(bytes),'existing item differs, repair into a new directory');
    return;
  }
  const tmp=join(dir,'.writing-'+randomUUID());
  const fd=openSync(tmp,'wx',0o600);
  try{
    try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
    linkSync(tmp,dest);
    syncDir(dir);
  }finally{unlinkSync(tmp)}
}

export function storeLocation(path,scope,create=false){
  need(Buffer.isBuffer(scope)&&scope.length===65&&/^[a-f0-9]{64}\n$/.test(scope.toString('utf8')),'pin marker');
  const dir=resolve(path);
  need(typeof process.getuid==='function'&&constants.O_NOFOLLOW&&constants.O_DIRECTORY,'local POSIX disk');
  if(create&&!lstatSync(dir,{throwIfNoEntry:false})){
    mkdirSync(dir,{mode:0o700});syncDir(dirname(dir));
  }
  const stat=lstatSync(dir);
  need(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0,'private directory');
  const marker=join(dir,'.scope');
  if(create&&!lstatSync(marker,{throwIfNoEntry:false})){
    // An interruption before the first link can leave only our temp files.
    need(readdirSync(dir).every(k=>/^\.writing-[a-f0-9-]{36}$/.test(k)),'unknown directory');
    install(dir,'.scope',scope);
  }
  need(file(marker).equals(scope),'different pins');
  return dir;
}
