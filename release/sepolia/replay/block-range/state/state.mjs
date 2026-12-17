// The requested name stays on stdin and out of command history and archive requests.
// Keep the output private. Never display untrusted post bodies as markup.
import {constants,openSync,readSync,fstatSync,closeSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {need} from './trie.mjs';
import {readState} from './read.mjs';

export function input(file) {
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const before=fstatSync(fd);
    need(before.isFile()&&before.size>0&&before.size<=8*1024*1024,'bounded regular file');
    const raw=Buffer.alloc(before.size);
    let offset=0;
    while(offset<raw.length) {
      const n=readSync(fd,raw,offset,raw.length-offset,null);
      need(n>0,'short input');
      offset+=n;
    }
    const after=fstatSync(fd);
    need(before.size===after.size&&before.mtimeMs===after.mtimeMs,'changed input');
    return raw;
  }finally{closeSync(fd)}
}

export function privateResult(value){
  // JSON stays data even if someone later copies the output to a terminal.
  const out=JSON.stringify(value,null,2).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
    c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  console.log(out);
}

export function selection(){
  const buf=Buffer.alloc(67);
  let count=0;
  while(count<buf.length){
    const n=readSync(0,buf,count,buf.length-count,null);
    if(!n)break;
    count+=n;
  }
  const name=buf.subarray(0,count).toString('utf8');
  need(/^[a-z0-9]{1,64}(?:\r?\n)?$/.test(name),'name');
  return name.trimEnd();
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [file,p,n,tip,binding,...extra]=process.argv.slice(2);
    need(extra.length===0&&[p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v)),'arguments');
    const value=readState(input(file),{point:Number(p),end:Number(n),tip,binding,name:selection()});
    privateResult(value);
  }catch{
    console.error('INCOMPLETE. Check the selected name, external height, tip, separate program binding and state file.');
    process.exitCode=1;
  }
}
