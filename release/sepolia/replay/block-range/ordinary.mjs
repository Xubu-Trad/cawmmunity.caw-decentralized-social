// Ordinary JSON-RPC. Both sources can be lookup-by-height only. The
// independently supplied hash and the verified state root resolve the fork.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {localArchive} from './collect.mjs';
import {restore} from './tip.mjs';

const address=a=>typeof a==='string'&&/^0x[a-f0-9]{40}$/.test(a);
const hash=a=>typeof a==='string'&&/^0x[a-f0-9]{64}$/.test(a);
const hex=n=>'0x'+n.toString(16);
const number=n=>Number.isSafeInteger(n)&&n>0&&n<2**48;
function invoke(binary,args,input){
  return execFileSync(resolve(binary),args,{input,env:{},timeout:90000,killSignal:'SIGKILL',
    maxBuffer:16<<20,stdio:['pipe','pipe','pipe']});
}

export async function ordinaryBlocks(convert,read,first,last,anchor){
  assert(number(first)&&number(last)&&last>=first&&last-first<4096&&hash(anchor),'range');
  assert.equal(await read('eth_chainId',[]),'0xaa36a7');
  const items=[];
  let size=0,txs=0,expected=anchor;
  for(let n=last;n>=first;n--){
    const b=await read('eth_getBlockByNumber',[hex(n),true]);
    assert(b.hash===expected&&b.number===hex(n)&&hash(b.parentHash)&&hash(b.stateRoot),'numbered header');
    assert(Array.isArray(b.transactions)&&b.transactions.length<=2048,'full transactions');
    assert((size+=Buffer.byteLength(JSON.stringify(b))+1)<(14<<20),'body budget');
    txs+=b.transactions.length;
    items.push(b);
    expected=b.parentHash;
  }
  const stateRoot=items[0].stateRoot;
  const blocks=invoke(convert,['blocks',String(first),String(last),anchor],JSON.stringify(items.reverse()));
  return {blocks,stateRoot,txs};
}

export async function ordinaryNodes(convert,read,last,root,targets){
  assert(number(last)&&hash(root)&&targets.length>0&&targets.length<=16&&targets.every(address));
  assert.equal(new Set(targets).size,targets.length);
  assert.equal(await read('eth_chainId',[]),'0xaa36a7');
  const accounts=[];
  for(const a of targets){
    const b=await read('eth_getProof',[a,[],hex(last)]);
    assert(b.address===a&&b.storageProof?.length===0&&b.accountProof?.length>0&&b.accountProof.length<=64);
    accounts.push(b);
  }
  return invoke(convert,['nodes',root,...targets],JSON.stringify(accounts));
}

// Only the local, pinned Cancun trial is accepted by this receiver. There
// is no public-network path into the funded-account replay executable.
export async function receive(reader,convert,lock,readBlocks,readProofs,n,anchor,out,disconnect=()=>{}){
  assert(n>=4&&n<=4096);
  const {blocks,stateRoot}=await ordinaryBlocks(convert,readBlocks,1,n,anchor);
  await disconnect('blocks');
  const targets=JSON.parse(invoke(reader,['--plan',String(n),anchor,resolve(lock)],blocks));
  assert.equal(targets.length,4);
  const nodes=await ordinaryNodes(convert,readProofs,n,stateRoot,targets);
  await disconnect('state');
  return restore(reader,lock,n,anchor,out,blocks,nodes);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [reader,convert,lock,b,s,n,hash,out,...extra]=process.argv.slice(2);
  try{
    assert(!extra.length&&out&&b!==s&&/^[1-9][0-9]{0,3}$/.test(n));
    console.log(JSON.stringify(await receive(reader,convert,lock,localArchive(b),localArchive(s),
      Number(n),hash,out),null,2));
  }catch{
    console.error('INCOMPLETE. Use ordinary.mjs READER DECODER LOCK BLOCK_RPC PROOF_RPC END HEAD NEW_FOLDER.');
    process.exitCode=1;
  }
}
