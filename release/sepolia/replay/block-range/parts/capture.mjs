// A plain block or a plain proof per file. No CAW records, transaction hints,
// owner address, username, application endpoint or builder-specific receipt.
import assert from 'node:assert/strict';
import {constants,openSync,closeSync,readSync,fstatSync,writeFileSync,
  lstatSync,realpathSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {localArchive} from '../collect.mjs';

export const hex=n=>'0x'+n.toString(16);
export const height=n=>Number.isSafeInteger(n)&&n>0&&n<=4096;
export const number=n=>Number.isSafeInteger(n)&&n>0&&n<2**48;
export const hash=s=>typeof s==='string'&&/^0x[a-f0-9]{64}$/.test(s);
const contract=s=>typeof s==='string'&&/^0x[a-f0-9]{40}$/.test(s);
export const blockFile=n=>{assert(number(n));return n+'.json'};
export const proofFile=(n,a)=>{assert(number(n)&&contract(a));return n+'-'+a+'.json'};
const decoder=new TextDecoder('utf-8',{fatal:true});
export function readBytes(path,max){
  assert(constants.O_NOFOLLOW&&constants.O_NONBLOCK,'POSIX offline reader');
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const st=fstatSync(fd);
    assert(st.isFile()&&st.size>0&&st.size<=max,'bounded regular file');
    const data=Buffer.alloc(st.size+1);
    let n=0;
    while(n<data.length){
      const got=readSync(fd,data,n,data.length-n,null);
      if(!got)break;
      n+=got;
    }
    assert.equal(n,st.size);
    const after=fstatSync(fd);
    assert(st.mtimeMs===after.mtimeMs&&st.size===after.size,'changed file');
    return data.subarray(0,n);
  }finally{closeSync(fd)}
}
export function readRecord(path,max=1<<20){
  return parseBoundedJson(decoder.decode(readBytes(path,max)));
}
export function pathOf(dir){
  assert(lstatSync(dir).isDirectory());
  return realpathSync(dir);
}
function output(dir){
  mkdirSync(dir,{mode:0o700});
  let total=0;
  return (name,result)=>{
    const bytes=Buffer.from(JSON.stringify(result)+'\n');
    assert(bytes.length<=(1<<20) && (total+=bytes.length)<=(16<<20),'segment size');
    writeFileSync(join(dir,name),bytes,{flag:'wx',mode:0o600,flush:true});
  };
}
export async function blocks(read,first,last,dir){
  assert(number(first)&&number(last)&&first<=last&&last-first<4096);
  assert.equal(await read('eth_chainId',[]),'0xaa36a7');
  const save=output(dir);
  for(let n=first;n<=last;n++){
    const x=await read('eth_getBlockByNumber',[hex(n),true]);
    assert(x.number===hex(n)&&Array.isArray(x.transactions)&&hash(x.hash));
    save(blockFile(n),x);
  }
  return {kind:'unverified blocks',first,last,count:last-first+1};
}
export async function proofs(read,plan,first,last,dir){
  const {height:n,targets}=plan;
  assert(number(n)&&Array.isArray(targets)&&targets.length===4&&targets.every(contract));
  assert(new Set(targets).size===4&&height(first)&&height(last)&&first<=last&&last<=4);
  assert.equal(await read('eth_chainId',[]),'0xaa36a7');
  const save=output(dir);
  for(const a of targets.slice(first-1,last)){
    const proof=await read('eth_getProof',[a,[],hex(n)]);
    assert(proof.address===a&&Array.isArray(proof.storageProof)&&!proof.storageProof.length);
    save(proofFile(n,a),proof);
  }
  return {kind:'unverified account paths',height:n,count:last-first+1};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,rpc,first,last,dir,plan,...extra]=process.argv.slice(2);
    assert(!extra.length&&dir&&String(+first)===first&&String(+last)===last);
    assert((mode==='blocks'&&!plan)||(mode==='proofs'&&plan));
    const read=localArchive(rpc);
    const info=mode==='blocks'?await blocks(read,+first,+last,dir):
      await proofs(read,readRecord(plan,4096),+first,+last,dir);
    console.log(JSON.stringify(info));
  }catch{
    console.error('INCOMPLETE. capture.mjs blocks|proofs LOCAL_RPC FIRST LAST NEW_DIR [PLAN]');
    process.exitCode=1;
  }
}
