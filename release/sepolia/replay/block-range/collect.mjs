// A name is never part of the source protocol. No eth_call, storage key,
// username index or prior application result is needed. Local Cancun trial.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {constants,openSync,readSync,closeSync,fstatSync} from 'node:fs';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';

const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const parse=bytes=>parseBoundedJson(decode(bytes));

// Split only at the outer list's commas and apply the normal one-MiB JSON
// parser to each row. No looser decoder for large archives.
function rows(bytes) {
  const s=decode(bytes).trim();
  assert(s.startsWith('[') && s.endsWith(']'));
  const values=[];
  let quoted=false,level=0,begin=1;
  for(let i=1;i<s.length-1;i++){
    const c=s[i];
    if(quoted && c==='\\\\'){i++;continue}
    if(c==='"'){quoted=!quoted;continue}
    if(quoted)continue;
    if(c==='[' || c==='{')assert(++level<=32);
    if(c===']' || c==='}')assert(--level>=0);
    if(!level && c===','){
      assert(values.length<9999);
      values.push(parseBoundedJson(s.slice(begin,i)));begin=i+1;
    }
  }
  assert(!quoted && level===0);
  values.push(parseBoundedJson(s.slice(begin,-1)));
  return values;
}

// Keep the read-only collector independent of the consensus client and
// its dependencies. One descriptor, one bounded snapshot, no special files.
function snapshot(path,limit) {
  const fd=openSync(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
  try{
    const st=fstatSync(fd);
    assert(st.isFile() && st.size>0 && st.size<=limit);
    const data=Buffer.alloc(st.size);
    let i=0;
    while(i<st.size){
      const n=readSync(fd,data,i,st.size-i);
      assert(n>0);i+=n;
    }
    assert.equal(readSync(fd,Buffer.alloc(1)),0);
    const end=fstatSync(fd);
    assert(st.size===end.size && st.mtimeMs===end.mtimeMs,'source changed');
    return data;
  }finally{closeSync(fd)}
}
const genesis='0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const isHash=x=>typeof x==='string' && /^0x[a-f0-9]{64}$/.test(x);
const qty=n=>'0x'+n.toString(16);
const address=x=>typeof x==='string' && /^0x[a-f0-9]{40}$/.test(x);
const proofQuery=(addr,head)=>[addr,[],{blockHash:head,requireCanonical:true}];
const key=(method,params)=>JSON.stringify([method,params]);

// Import existing local raw responses. Drop all non-range calls, every
// storage selector and every storage proof before exposing the source.
export function stripped(file) {
  const raw=snapshot(file,8*1024*1024);
  const reads=rows(raw);
  assert(Array.isArray(reads) && reads.length<=10000);
  const keep=new Map();
  for(const row of reads){
    assert(Array.isArray(row) && row.length===2 && typeof row[0]==='string');
    const [method,params]=parseBoundedJson(row[0]);
    let value=row[1],k=key(method,params);
    if(method==='eth_getProof'){
      const [who,,pin]=params;
      assert(pin.requireCanonical===true && isHash(pin.blockHash) && address(who) && value.address===who);
      k=key(method,proofQuery(who,pin.blockHash));
      value={address:who,accountProof:value.accountProof};
    }else if(!['eth_chainId','eth_getBlockByHash','eth_getRawTransactionByHash','eth_getTransactionReceipt'].includes(method))continue;
    if(keep.has(k))assert.deepEqual(keep.get(k),value,'inconsistent source');
    keep.set(k,value);
  }
  return async(method,params)=>{
    const answer=keep.get(key(method,params));
    assert(answer!==undefined,'missing archive method '+method);
    return answer;
  };
}

// A standby archive can offer an ordinary loopback JSON-RPC endpoint. Only
// the six public read methods used by the collectors are permitted. No redirects.
export function localArchive(origin) {
  assert(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(origin) && new URL(origin).origin===origin);
  let id=0;
  return async(method,params)=>{
    assert(['eth_chainId','eth_getBlockByHash','eth_getBlockByNumber','eth_getRawTransactionByHash',
      'eth_getTransactionReceipt','eth_getProof'].includes(method));
    const seq=++id;
    const r=await fetch(origin,{method:'POST',credentials:'omit',redirect:'error',
      cache:'no-store',signal:AbortSignal.timeout(12000),headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:seq,method,params})});
    assert.equal(r.status,200);
    let size=0;const chunks=[];
    for await(const chunk of r.body){
      assert((size+=chunk.byteLength)<=(1<<20),'RPC bounds');
      chunks.push(chunk);
    }
    const answer=parse(Buffer.concat(chunks));
    assert(answer.id===seq && answer.jsonrpc==='2.0' && !answer.error && answer.result!=null,method);
    return answer.result;
  };
}

async function range(rpc,number,hash,includeReceipts) {
  assert(Number.isSafeInteger(number) && number>=4 && number<=4096 && isHash(hash),'external tip');
  assert.equal(await rpc('eth_chainId',[]),'0xaa36a7');
  const blocks=[],contracts=[];
  let next=hash,total=0;
  for(let n=number;n>=1;--n){
    const b=await rpc('eth_getBlockByHash',[next,false]);
    assert.equal(b.hash,next);
    assert(b.number===qty(n) && b.timestamp===qty(1900000000+n) && isHash(b.parentHash),'local range');
    const {transactions,uncles,withdrawals,totalDifficulty,size,...header}=b;
    assert(Array.isArray(transactions) && transactions.length<=128 &&
      uncles?.length===0 && withdrawals?.length===0,'trial body');
    const entries=[];
    for (const txid of transactions){
      assert(isHash(txid));
      const raw=await rpc('eth_getRawTransactionByHash',[txid]);
      assert(typeof raw==='string' && raw.length<=(262144+2) && /^0x(?:[a-f0-9]{2})+$/.test(raw));
      if(!includeReceipts){entries.push({txid,raw});continue}
      const receipt=await rpc('eth_getTransactionReceipt',[txid]);
      assert(receipt.transactionHash===txid && receipt.blockHash===next &&
        receipt.transactionIndex===qty(entries.length) && receipt.blockNumber===qty(n),'receipt position');
      if(n<=4 && entries.length===0){
        assert(address(receipt.contractAddress));
        contracts[n-1]=receipt.contractAddress;
      }
      entries.push({txid,raw,receipt});
    }
    const item={header,entries};
    assert((total+=Buffer.byteLength(JSON.stringify(item)))<14*(1<<20),'archive bound');
    blocks.push(item);next=b.parentHash;
  }
  assert.equal(next,genesis,'isolated genesis only');
  return {blocks:blocks.reverse(),contracts};
}

export async function bodies(rpc,number,hash) {
  return (await range(rpc,number,hash,false)).blocks;
}

export async function paths(rpc,contracts,hash) {
  assert(Array.isArray(contracts)&&contracts.length===4&&isHash(hash));
  assert(new Set(contracts).size===4 && contracts.every(address),'contract count');
  const accounts=[];
  for(const who of contracts){
    const proof=await rpc('eth_getProof',proofQuery(who,hash));
    assert(proof.address===who && proof.accountProof?.length>0 && proof.accountProof.length<=64);
    accounts.push(proof.accountProof);
  }
  return accounts;
}

export async function collect(rpc,number,hash) {
  const {blocks,contracts}=await range(rpc,number,hash,true);
  const accounts=await paths(rpc,contracts,hash);
  const packet={schema:'community.caw/local/block-range/1',blocks,accounts};
  assert(Buffer.byteLength(JSON.stringify(packet))<16*(1<<20));
  return packet;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,input,n,hash,file,...extra]=process.argv.slice(2);
    assert(['--import','--archive'].includes(mode) && file && !extra.length && /^[1-9]\d{0,3}$/.test(n));
    const packet=await collect(mode==='--archive'?localArchive(input):stripped(input),Number(n),hash);
    writeFileSync(file,JSON.stringify(packet)+'\n',{flag:'wx',mode:0o600,flush:true});
    console.log('Collected '+n+' local blocks. Independent verification required.');
  }catch{
    console.error('INCOMPLETE. Check the separate tip, historical block bodies and account proof support.');
    process.exitCode=1;
  }
}
