// Bring incomplete receipt archives together on a reader's local disk.
// Archive A and archive B may each cover only some entries in the SAME block.
// Untrusted candidates are separate from the normal verified history store.
// No endpoint, credential, username, transaction lookup or signing authority.
import {createHash} from 'node:crypto';
import {lstatSync,opendirSync,realpathSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need,data,trialHeaders} from '../state/trie.mjs';
import {input} from '../state/state.mjs';
import {ordinary} from '../state/pieces.mjs';
import {inspectRows,emptyRoot} from './receipts.mjs';
import {checkedPath,collect,checkRequest} from './acquire.mjs';
import {retain,retained} from './retain.mjs';
import {install,storeLocation,file} from './private-files.mjs';
import {flags} from './recover.mjs';

const MiB=1024*1024;
const digest=b=>createHash('sha256').update(b).digest('hex');
const marker=({end,tip,binding})=>Buffer.from(digest(JSON.stringify(['caw/receipt-fragments/1',end,tip,binding]))+'\n');
const filename=bytes=>'fragment-'+digest(bytes)+'.ndjson';
const line=value=>Buffer.from(JSON.stringify(value)+'\n');
const hex=n=>'0x'+n.toString(16);
const quantity=x=>typeof x==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/.test(x);
const blockKeys=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom '+
  'difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot '+
  'blobGasUsed excessBlobGas parentBeaconBlockRoot hash').split(' ');
const take=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]));
const parse=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

function number(x,min,max){
  need(quantity(x)&&Number(x)>=min&&Number(x)<=max,'position');
  return Number(x);
}
function result(row){
  need(row&&typeof row==='object'&&!Object.hasOwn(row,'error'),'record');
  if(Object.hasOwn(row,'result')||Object.hasOwn(row,'jsonrpc')){
    need(row.jsonrpc==='2.0'&&row.result&&typeof row.result==='object'&&
      !Object.hasOwn(row.result,'result')&&!Object.hasOwn(row.result,'jsonrpc')&&
      Object.keys(row).every(k=>['id','jsonrpc','result'].includes(k)),'rpc');
    return row.result;
  }
  return row;
}
function receipt(row,end){
  const r=take(row,['blockNumber','blockHash','transactionIndex','type','status','cumulativeGasUsed','logsBloom','logs']);
  const height=number(r.blockNumber,1,end),index=number(r.transactionIndex,0,127);
  data(r.blockHash,32);data(r.logsBloom,256);
  need(['0x0','0x1','0x2'].includes(r.type)&&['0x0','0x1'].includes(r.status)&&
    quantity(r.cumulativeGasUsed)&&r.cumulativeGasUsed!=='0x0','receipt fields');
  need(Array.isArray(r.logs)&&r.logs.length<=128&&(!r.logs.length||r.status==='0x1'),'logs');
  r.logs=r.logs.map(log=>{
    const identity={removed:false,blockHash:r.blockHash,blockNumber:r.blockNumber,transactionIndex:r.transactionIndex};
    for(const [k,v] of Object.entries(identity))need(!Object.hasOwn(log,k)||log[k]===v,'wrong log source');
    const out=take(log,['address','topics','data']);
    data(out.address,20);
    need(Array.isArray(out.topics)&&out.topics.length<=4,'topics');
    for(const t of out.topics)data(t,32);
    need(typeof out.data==='string'&&out.data.length<=32770,'log bytes');
    data(out.data,(out.data.length-2)/2);
    if(Object.hasOwn(log,'logIndex')){number(log.logIndex,0,1023);out.logIndex=log.logIndex}
    return out;
  });
  // Preserve optional positions until validation, drop client-only metadata
  // including transaction hashes, sender, gas price, local IDs and labels.
  return {key:'r:'+height+':'+index,value:r};
}
function extract(row,pins){
  const item=result(row);
  if(Array.isArray(item)){
    need(item.length<=128,'group');
    return item.map(r=>receipt(r,pins.end));
  }
  if(Object.hasOwn(item,'number')){
    const n=number(item.number,1,pins.end);
    const h=ordinary(item);
    need(h[16]===emptyRoot&&item.timestamp===hex(1900000000+n),'trial header');
    // RPC transaction labels cannot establish a count or identify a sender.
    return [{key:'h:'+n,value:{...take(item,blockKeys),uncles:[],withdrawals:[],transactions:[]}}];
  }
  if(Object.hasOwn(item,'accountProof')){
    const i=pins.roles.findIndex(([a])=>a===item.address);
    need(i!==-1&&Array.isArray(item.storageProof)&&!item.storageProof.length,'terminal account only');
    const value=take(item,['address','balance','nonce','storageHash','codeHash','accountProof','storageProof']);
    need(value.codeHash===pins.roles[i][1]&&quantity(value.nonce)&&typeof value.balance==='string'&&
      /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(value.balance),'program');
    data(value.storageHash,32);
    need(Array.isArray(value.accountProof)&&value.accountProof.length>0&&value.accountProof.length<=128,'proof bound');
    for(const p of value.accountProof)data(p);
    return [{key:'p:'+i,value}];
  }
  return [receipt(item,pins.end)];
}

function onDisk(dir){
  const names=[],fd=opendirSync(dir);
  try{
    for(let e;(e=fd.readSync());){
      if(e.name==='.scope'||/^\.writing-[a-f0-9-]{36}$/.test(e.name))continue;
      need(/^fragment-[a-f0-9]{64}\.ndjson$/.test(e.name)&&e.isFile(),'store record');
      need(names.push(e.name)<=64,'store count');
    }
  }finally{fd.closeSync()}
  return names.sort();
}

function index(dir,paths,pins){
  const seen=new Map(),saved=onDisk(dir),added=[];
  let size=0,count=0,kept=0,records=0;
  for(const [i,path] of [...saved.map(n=>join(dir,n)),...paths].entries()){
    const own=i<saved.length;
    need(lstatSync(path).size<=8*MiB,'input bound');
    const raw=file(path);
    need((size+=raw.length)<=40*MiB,'read bound');
    if(own)need(filename(raw)===saved[i],'fragment changed');
    const fresh=[];
    for(const s of parse(raw).split(/\r?\n/)){
      if(!s)continue;
      need(++count<=32768,'rows');
      for(const {key,value} of extract(parseBoundedJson(s),pins)){
        need(++records<=32768,'records');
        if(seen.has(key)){
          need(JSON.stringify(seen.get(key))===JSON.stringify(value),'conflicting position');
          continue;
        }
        seen.set(key,value);
        fresh.push(line(value));
      }
    }
    if(own){kept+=raw.length;continue}
    if(fresh.length){
      const bytes=Buffer.concat(fresh);
      need(bytes.length<=8*MiB&&saved.length+added.length<64,'storage bound');
      kept+=bytes.length;
      added.push(bytes);
    }
  }
  need(kept<=32*MiB,'retention bound');
  return {seen,added};
}

// Produce only positions to request. The last index is unknown until the
// terminal cumulative gas and the full receipt commitment both agree.
// Even a plausible uninterrupted prefix is never a usable account view.
function examine(seen,pins){
  const {end,tip,roles}=pins;
  const headers=[],batches=new Map(),missing=[];
  const byBlock=new Map();
  for(const [key,value] of seen){
    if(!key.startsWith('r:'))continue;
    const n=Number(value.blockNumber),i=Number(value.transactionIndex);
    if(!byBlock.has(n))byBlock.set(n,new Map());
    byBlock.get(n).set(i,value);
  }
  for(let n=1;n<=end;n++){
    const block=seen.get('h:'+n);
    if(!block){missing.push({header:n});continue}
    const next=seen.get('h:'+(n+1));
    if(n===end)need(block.hash===tip,'terminal anchor');
    else if(next)need(block.hash===next.parentHash,'history link');
    const h=ordinary(block);
    headers.push(h);
    const rows=byBlock.get(n)??new Map();
    const gas=BigInt(block.gasUsed);
    let lastGas=0n;
    const wanted=[],values=[];
    const last=rows.size?Math.max(...rows.keys()):-1;
    for(let i=0;i<=last;i++){
      const r=rows.get(i);
      if(!r){wanted.push(i);continue}
      const total=BigInt(r.cumulativeGasUsed);
      need(r.blockHash===block.hash&&total>lastGas&&total<=gas,'receipt range');
      lastGas=total;
      values.push(r);
    }
    if(lastGas<gas){
      need(last<127,'group budget');
      wanted.push(last+1);
    }
    if(wanted.length){
      missing.push({block:n,positions:wanted,tailUnknown:lastGas<gas});
      continue;
    }
    inspectRows(h,block.hash,n,values);
    batches.set(n,values);
  }
  if(headers.length===end)trialHeaders(headers,end,tip);
  const final=seen.get('h:'+end);
  for(const [i,[address,code]] of roles.entries()){
    const p=seen.get('p:'+i);
    if(!p)missing.push({terminalRole:i});
    else if(final)checkedPath(p,address,code,final.stateRoot);
  }
  return {missing,batches};
}

function lookup(seen,batches,{roles,end}){
  return async (method,params)=>{
    if(method==='eth_chainId')return '0xaa36a7'; // trial profile only
    if(method==='eth_getBlockByNumber')return seen.get('h:'+Number(params[0]));
    if(method==='eth_getBlockReceipts')return batches.get(Number(params[0]));
    if(method==='eth_getProof'&&!params[1].length&&params[2]===hex(end))
      return seen.get('p:'+roles.findIndex(([address])=>address===params[0]));
    throw Error('outside receipt inventory');
  };
}

export async function assemble(dest,pins,paths=[],plan=false,headersOnly=false){
  checkRequest(pins);
  need(Object.keys(pins).length===4&&typeof dest==='string'&&dest&&
    typeof plan==='boolean'&&typeof headersOnly==='boolean'&&(!headersOnly||plan)&&Array.isArray(paths)&&paths.length<=64&&(!plan||!paths.length),'scope');
  const output=resolve(dest);
  need(realpathSync(resolve(output,'..'))===resolve(output,'..'),'trusted parent');
  const unique=new Set();
  for(const path of paths){
    const f=realpathSync(path);
    need(f===resolve(path)&&!unique.has(f)&&f!==output&&!f.startsWith(output+sep)&&!output.startsWith(f+sep),'input');
    unique.add(f);
  }
  const scope=marker(pins);
  const root=storeLocation(output,scope,!plan);
  const candidate=storeLocation(join(root,'candidates'),scope,!plan);
  const {seen,added}=index(candidate,paths,pins);
  const {missing,batches}=examine(seen,pins);
  if(headersOnly){
    // Only after all headers link to the externally supplied tip and every
    // terminal program path checked. Do not send candidate logs, post data
    // or transaction labels into the replay process.
    need(missing.length>0&&missing.every(m=>Number.isSafeInteger(m.block)),'requires a receipt gap only');
    const headers=Array.from({length:pins.end},(_,i)=>seen.get('h:'+(i+1)));
    return {headers};
  }
  const source=lookup(seen,batches,pins);
  // Do all possible checks before installing anything. Duplicate labels
  // cannot force a preference. Contradictions require a separate clean set.
  const valid=missing.length?null:await collect([source],pins);
  if(plan)return {complete:!!valid,missing};
  for(const bytes of added)install(candidate,filename(bytes),bytes);
  if(!valid)return {complete:false,missing};
  const destHistory=join(root,'history');
  await retain(destHistory,pins,[source]);
  const reopened=await collect([retained(destHistory,pins)],pins);
  need(reopened.files.every((raw,i)=>raw.equals(valid.files[i])),'different retained inventory');
  const {end,receipts,names,posts,failed}=valid.report;
  return {complete:true,scope:'LOCAL_RECEIPT_ASSEMBLY',end,receipts,names,posts,failed,
    multiReceiptBlocks:[...batches.values()].filter(rows=>rows.length>1).length,
    reopened:true,choiceSent:false,writeEnabled:false,...flags};
}

export async function main(argv){
  const [mode,dest,n,tip,binding,rolesFile,...files]=argv;
  const headersOnly=mode==='--headers';
  const plan=mode==='--plan'||headersOnly;
  need(rolesFile&&/^[1-9][0-9]{0,3}$/.test(n)&&
    (plan?!process.stdout.isTTY&&!files.length:mode==='--join'),'arguments');
  const bytes=input(rolesFile);
  need(bytes.length<=2048,'roles');
  const pins={end:Number(n),tip,binding,roles:parseBoundedJson(parse(bytes),2048)};
  const result=await assemble(dest,pins,files,plan,headersOnly);
  if(headersOnly){
    const bytes=Buffer.concat(result.headers.map(line));
    need(bytes.length<=8*MiB,'header output');
    process.stdout.write(bytes);
    return;
  }
  if(plan){
    if(result.missing.length)process.stdout.write(Buffer.concat(result.missing.map(line)));
    else console.error('Inputs covered. Run --join to install the checked history.');
    return;
  }
  need(result.complete,'incomplete');
  console.log(JSON.stringify(result));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main(process.argv.slice(2)).catch(()=>{
    console.error('INCOMPLETE. Check pins and held records. Redirect --plan to a private file. Isolate conflicting inputs in a fresh directory.');
    process.exitCode=2;
  });
