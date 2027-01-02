// Private optional observer. Automatic stdout has no roots, clock times, pins,
// roles, paths, archive data or usernames. Do not publish inputs or results.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {closeSync,constants,fsyncSync,lstatSync,openSync,readSync,readdirSync,realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {digest,stamp,store,hash,clock,encode} from './collect.mjs';
import {chain,uint} from './common-window.mjs';
import {outsideCheck,verifyReturn} from './common-reader.mjs';
import {readPoint} from './outside-return.mjs';

export function controls(o){
  // Random local labels for shared control, never hashes of a real name.
  assert(fields(o,'schema chain earlier fresh excluded')&&o.chain===chain&&o.schema==='caw/sepolia/local-control/1');
  const groups=[o.earlier,o.fresh,o.excluded];
  assert(groups.every(x=>Array.isArray(x)&&x.length>=1&&x.length<=32&&x.every(digest)));
  const assigned=groups.flat();
  assert.equal(new Set(assigned).size,assigned.length,'overlapping control');
  return true;
}

export function commitLocal(files,mark,salt){
  assert(files.length===4&&files.every(b=>Buffer.isBuffer(b)&&b.length>0&&b.length<=1048576));
  assert(uint(mark)&&digest(salt));
  const [policy,older,reference,dependencies]=files.map(decode);
  assert(policy.method==='outside');
  controls(dependencies);
  const ref=outsideCheck(reference,policy,older,mark,mark);
  const receipt={schema:'caw/sepolia/held-window/1',chain,mark,salt,digests:files.map(hash)};
  return {policy,older,reference,ref,receipt};
}

export function reopenLocal(files,encoded,external){
  assert(digest(external)&&hash(encoded)===external,'earlier receipt does not match');
  const held=decode(encoded);
  const saved=commitLocal(files,held.mark,held.salt);
  assert(encode(saved.receipt).equals(encoded),'local choice changed');
  return saved;
}
function isolate(){
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(v=>v.internal));
  const directory=lstatSync('.');
  assert(directory.isDirectory()&&directory.uid===process.getuid()&&(directory.mode&0o077)===0&&
    realpathSync('.')===process.cwd(),'private directory');
}
function strict(path){
  const info=lstatSync(path);
  assert(info.isFile()&&info.nlink===1&&info.uid===process.getuid()&&(info.mode&0o077)===0);
  return readPoint(path);
}
const source=['policy.json','prior.json','reference.json','controls.json'];
const only=names=>assert.deepEqual(readdirSync('.').sort(),[...names].sort());
function save(path,bytes){
  assert.equal(store(path,bytes),hash(bytes));
  const dir=openSync('.',constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(dir)}finally{closeSync(dir)}
  assert.strictEqual(strict(path).equals(bytes),true);
}
function readPin(){
  assert(!process.stdin.isTTY,'use the earlier separate receipt');
  const b=Buffer.alloc(66);
  let n=0;
  while(n<b.length){
    const next=readSync(0,b,n,b.length-n,null);
    if(!next)break;
    n+=next;
  }
  assert(n===65&&b[64]===10);
  const pin=b.subarray(0,64).toString('utf8');
  assert(digest(pin));
  return pin;
}
// Keep both later files stable for the entire verification. A changed
// download is inconclusive even when the already-read bytes were valid.
export async function stableDownloads(read,verify){
  const first=[read(0),read(1)];
  assert(first.every(x=>Buffer.isBuffer(x)&&x.length>0&&x.length<=1048576));
  const result=await verify(...first.map(decode));
  for(let i=0;i<2;i++)assert(first[i].equals(read(i)),'download changed');
  return result;
}

async function execute(action){
  assert(['reserve','current','historical'].includes(action));
  process.umask(0o077);
  isolate();
  const name='receipt.json',tag='keep-apart.txt',later=['publicnode.json','lodestar.json'];
  if(action==='reserve'){
    only(source);
    const files=source.map(strict);
    const {receipt,policy,ref}=commitLocal(files,clock(),randomBytes(32).toString('hex'));
    const raw=encode(receipt);
    save(name,raw);
    save(tag,Buffer.from(hash(raw)+'\n'));
    only([...source,name,tag]);
    reopenLocal(source.map(strict),strict(name),strict(tag).toString('ascii').trimEnd());
    isolate();
    const finish=clock();
    assert(finish>=receipt.mark&&finish+policy.error<stamp(ref.slot)+1800);
    console.log('RETAIN LOCALLY. Keep the receipt pin separately before receiving either download.');
    return;
  }
  only([...source,name,...later]);
  const external=readPin();
  const saved=reopenLocal(source.map(strict),strict(name),external);
  const result=await stableDownloads(i=>strict(later[i]),(one,two)=>
    verifyReturn({...saved,one,two,mark:saved.receipt.mark,mode:action}));
  only([...source,name,...later]);
  reopenLocal(source.map(strict),strict(name),external);
  isolate();
  const finish=clock();
  if(action==='current')assert(finish>=result.checkedAt&&finish<result.expiresExclusive);
  console.log(result.scope+'. No claim of independent custody, initial trust or release approval.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{assert.equal(process.argv.length,3);await execute(process.argv[2])}
  catch{console.error('INCOMPLETE. Keep local inputs apart. No acceptance.');process.exitCode=2}
}

// Shared only by the optional offline policy preparation step.
export {isolate,strict,only,save};
