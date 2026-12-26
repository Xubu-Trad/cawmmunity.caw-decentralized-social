// Read-only inventory collector. A name and the builder's database are never
// inputs. Fail over separately for every record. A new port proves no custody.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {individual} from './individual.mjs';
import {read} from '../../../observer/transport.mjs';
import {ordinary} from '../state/pieces.mjs';
import {input} from '../state/state.mjs';
import {data,need} from '../state/trie.mjs';
import {inspectRows,emptyRoot} from './receipts.mjs';
import {recover,recoverRange,bindingOf,flags} from './recover.mjs';

const blockFields=new Set(('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot '+
  'logsBloom difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas '+
  'withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot hash uncles withdrawals transactions').split(' '));
const q=n=>'0x'+n.toString(16);
const hex32=h=>typeof h==='string'&&/^0x[0-9a-f]{64}$/.test(h);
const height=n=>typeof n==='string'&&/^0x[1-9a-f][0-9a-f]*$/.test(n)&&BigInt(n)<=0xffffffffffffffffn;
export function reader(endpoint){
  need(typeof endpoint==='string','local source');
  if(!endpoint.startsWith('tx+'))return rpcFor(endpoint,false);
  const rpc=rpcFor(endpoint.slice(3),true);
  let requested=0;
  return async(method,params,expectedHash)=>{
    need(method!=='eth_getTransactionReceipt','no standalone transaction lookup');
    if(method!=='eth_getBlockReceipts')return rpc(method,params);
    need(Array.isArray(params)&&params.length===1&&height(params[0])&&hex32(expectedHash),'receipt group');
    // Never send a label supplied by a different endpoint. Re-read this
    // source's own block, verify its header, then resolve bounded hints.
    const b=await rpc('eth_getBlockByNumber',[params[0],false]);
    ordinary(b);
    need(b.hash===expectedHash&&b.number===params[0],'receipt header');
    return individual(b,key=>{
      need(++requested<=4096,'individual request budget');
      return rpc('eth_getTransactionReceipt',[key]);
    });
  };
}
function rpcFor(endpoint,byHash){
  need(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(endpoint)&&new URL(endpoint).origin===endpoint,'local archive only');
  return async(method,params)=>{
    need(Array.isArray(params)&&(
      (method==='eth_chainId'&&params.length===0)||
      (method==='eth_getBlockByNumber'&&params.length===2&&height(params[0])&&params[1]===false)||
      (method==='eth_getBlockReceipts'&&!byHash&&params.length===1&&height(params[0]))||
      (method==='eth_getTransactionReceipt'&&byHash&&params.length===1&&hex32(params[0]))||
      (method==='eth_getProof'&&params.length===3&&/^0x[0-9a-f]{40}$/.test(params[0])&&
        Array.isArray(params[1])&&!params[1].length&&height(params[2]))
    ),'only ordinary public reads');
    const answer=await read(endpoint,{method,jsonrpc:'2.0',id:1,params});
    need(answer?.jsonrpc==='2.0'&&answer.id===1&&answer.result!=null&&Object.keys(answer).length===3,'reply');
    return answer.result;
  };
}

const row=()=>({used:0,unavailable:0,invalid:0});
export class Missing extends Error {
  constructor(part,index){
    super('no verified '+part+' '+index);
    this.part=part;this.index=index;
  }
}
export async function inventory(sources){
  need(Array.isArray(sources)&&sources.length>0&&sources.length<=4&&
    new Set(sources).size===sources.length&&sources.every(x=>typeof x==='function'),'archive count');
  const metrics=sources.map(()=>({chain:false,header:row(),receipts:row(),account:row()}));
  for(const [i,rpc] of sources.entries()){
    try{metrics[i].chain=await rpc('eth_chainId',[])==='0xaa36a7'}catch{}
  }
  if(!metrics.some(m=>m.chain))throw new Missing('chain',11155111);
  async function choose(part,index,method,params,validate,expectedHash){
    for(const [i,rpc] of sources.entries()){
      if(!metrics[i].chain)continue;
      const count=metrics[i][part];
      let item;
      try{item=await rpc(method,structuredClone(params),expectedHash)}
      catch{count.unavailable++;continue}
      try{
        const canonical=validate(item);
        count.used++;
        return canonical;
      }catch{count.invalid++}
    }
    throw new Missing(part,index);
  }
  return {choose,metrics};
}

export function checkedPath(proof,address,code,stateRoot){
  const p=inspectEthereumStateProof(proof,{address,stateRoot,storageKeys:[]});
  need(p.proofVerified&&p.accountExists&&p.codeHash===code,'runtime binding');
  return proof;
}

function encoded(list){
  const bytes=Buffer.from(list.map(item=>JSON.stringify(item)+'\n').join(''));
  need(bytes.length>0&&bytes.length<=8388608,'inventory size');
  return bytes;
}
export function checkRequest({end,tip,binding,roles,points=[end]}){
  need(Number.isSafeInteger(end)&&end>=5&&end<=4096&&hex32(tip),'boundary');
  need(Array.isArray(roles)&&roles.length===4&&roles.every(r=>Array.isArray(r)&&r.length===2)&&
    new Set(roles.map(x=>x[0])).size===4&&bindingOf(roles)===binding,'independent program binding');
  for(const [address,code] of roles){data(address,20);data(code,32)}
  need(Array.isArray(points)&&points.length>0&&points.length<=16&&points.includes(end)&&
    points.every((v,i)=>Number.isSafeInteger(v)&&v>=5&&v<=end&&(!i||points[i-1]<v)),'views');
}

// Shared by single-source intake and the staged header / receipt collector.
// Both paths keep exactly the same authenticated fields.
export function checkedHeader(b,target,n,later,origin){
  const h=ordinary(b);
  need(b.hash===target&&b.number===q(n)&&
    (origin===undefined?b.timestamp===q(1900000000+n):BigInt(b.timestamp)>0n&&
    BigInt(b.timestamp)<later&&(n!==1||b.parentHash===origin))&&
    h[16]===emptyRoot,'wrong chain');
  // Reconstruct only the RPC fields that enter this trial reader.
  // The display-only hash list cannot prove transaction association.
  return Object.fromEntries(Object.entries(b).filter(([key])=>blockFields.has(key)));
}
export function checkedReceipts(h,target,n,rows){
  const checked=inspectRows(h,target,n,rows);
  need(checked.length&&checked.every(v=>v.type!=='0x3'),'trial receipt');
  // Keep just the checked receipt payload and positions. Ignore sender,
  // price, transaction labels and other uncommitted service metadata.
  return checked.map(({type,ok,logs},i)=>({type,status:ok?'0x1':'0x0',blockHash:target,
    blockNumber:q(n),transactionIndex:q(i),cumulativeGasUsed:rows[i].cumulativeGasUsed,
    logsBloom:rows[i].logsBloom,logs}));
}

export async function collect(sources,options,record){
  return collectAt(sources,options,record);
}
export async function collectRange(sources,options,record){
  data(options.origin,32);
  need(BigInt(options.origin)!==0n,'independent local parent');
  return collectAt(sources,options,record,options.origin);
}
async function collectAt(sources,options,record,origin){
  checkRequest(options);
  const {end,tip,binding,roles,points=[end]}=options;
  const {choose,metrics}=await inventory(sources);
  const blocks=[],receipts=[],proofs=[];
  let target=tip,size=0,later=1n<<64n;
  function keep(rows,value){
    size+=Buffer.byteLength(JSON.stringify(value))+1;
    need(size<=24*1024*1024,'inventory bytes');
    rows.push(value);
  }
  async function takeProofs(){
    for(const [i,[address,code]] of roles.entries()){
      const proof=await choose('account',i,'eth_getProof',[address,[],q(end)],
        item=>checkedPath(item,address,code,blocks[0].stateRoot));
      keep(proofs,proof);
      if(record)await record('account',i,proof);
    }
  }
  for(let n=end;n>=1;n--){
    const block=await choose('header',n,'eth_getBlockByNumber',[q(n),false],b=>{
      return checkedHeader(b,target,n,later,origin);
    });
    const h=ordinary(block);
    later=BigInt(block.timestamp);
    keep(blocks,block);
    // Retain the terminal paths while they are available. Reopening a
    // directory goes through the same validations as a new RPC response.
    if(record){
      await record('header',n,block);
      if(n===end)await takeProofs();
    }
    if(h[5]===emptyRoot){
      // The header itself must prove emptiness, including the transaction
      // root, gas and bloom. A timeout or empty RPC array is never enough.
      inspectRows(h,target,n,[]);
    }else{
      const batch=await choose('receipts',n,'eth_getBlockReceipts',[q(n)],rows=>{
        return checkedReceipts(h,target,n,rows);
      },target);
      keep(receipts,batch);
      if(record)await record('receipts',n,batch);
    }
    target=block.parentHash;
  }
  if(!record)await takeProofs();
  const files=[encoded(blocks.reverse()),encoded(receipts.reverse()),encoded(proofs)];
  const h=origin===undefined?recover(files,{tip,end,binding,points}):recoverRange(files,options);
  const v=h.views.get(end);
  return {files,report:{scope:'RECEIPT_ARCHIVE_READ',end,receipts:h.receipts,names:v.records.size,
    posts:v.posts,failed:v.reverted,metrics,...flags}};
}

export async function save(folder,sources,options){
  const {files,report}=await collect(sources,options);
  // Do not install partial results or replace a user's prior archive. A
  // report is the last file and never serves as the next reader's trust.
  mkdirSync(folder,{mode:0o700});
  const put=(k,v)=>writeFileSync(join(folder,k),v,{flag:'wx',mode:0o600});
  for(const [i,key] of ['blocks','receipts','proofs'].entries())put(key+'.ndjson',files[i]);
  put('report.json',JSON.stringify(report,null,2)+'\n');
  return report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [folder,n,tip,binding,rolesFile,...urls]=process.argv.slice(2);
    need(/^[1-9][0-9]{0,3}$/.test(n)&&urls.length>=1&&urls.length<=4&&new Set(urls).size===urls.length,'arguments');
    const roles=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(rolesFile)));
    const result=await save(folder,urls.map(reader),{end:Number(n),tip,binding,roles});
    console.log(JSON.stringify(result,null,2));
  }catch(err){
    console.error('INCOMPLETE. '+(err instanceof Missing?err.message:'Check the local pins, range, destination and archive sources.'));
    process.exitCode=2;
  }
}
