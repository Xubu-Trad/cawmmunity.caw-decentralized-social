// Complementary ordinary RPC archives. These are independent file shapes,
// not necessarily independent operators. Only explicit loopback reads.
// Nothing returned here is evidence of recovery. Disconnect and run the
// two offline readers before and after cutoff.
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {lstatSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {read} from '../../../observer/transport.mjs';
import {ordinary} from '../state/pieces.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {file,install,storeLocation} from './private-files.mjs';
import {reader,collect} from './acquire.mjs';
import {retain,retained} from './retain.mjs';
import {rolesFrom,directory,save} from './custody-intake.mjs';
import {main as reference} from './custody-reference.mjs';
import {unpack} from './recover.mjs';

const sum=b=>createHash('sha256').update(b).digest('hex');
const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const hex=i=>'0x'+i.toString(16);
const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
const decode=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b));
const head=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom '+
 'difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot '+
 'blobGasUsed excessBlobGas parentBeaconBlockRoot hash uncles withdrawals transactions').split(' ');
const fields=('type chainId transactionIndex blockNumber blockHash from to gas value input nonce hash '+
 'accessList maxFeePerGas maxPriorityFeePerGas r s yParity v').split(' ');
function select(obj,keys){
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
}
function block(o,n,expected){
  need(o.number===hex(n)&&o.hash===expected&&Array.isArray(o.transactions)&&
    o.transactions.length<=29&&!Object.hasOwn(o,'jsonrpc'),'full block');
  const transactions=[];
  for(const [i,t] of o.transactions.entries()){
    need(t.type==='0x2'&&t.blockHash===expected&&t.blockNumber===hex(n)&&
      t.transactionIndex===hex(i)&&t.chainId==='0xaa36a7','wrong envelope or position');
    transactions.push(select(t,fields));
  }
  ordinary({...o,transactions:transactions.map(t=>t.hash)});
  return {...select(o,head),transactions};
}

async function bodies(url,work,tag,options){
  const {end,roles,tip}=options;
  storeLocation(work,tag,true);
  let fetched=0,txs=0,size=0,expected=tip;
  async function take(key,method,params,verify){
    const path=join(work,key);
    let x;
    if(present(path))x=verify(decode(file(path)));
    else{
      const reply=await read(url,{method,jsonrpc:'2.0',id:1,params});
      need(reply?.jsonrpc==='2.0'&&reply.id===1&&Object.hasOwn(reply,'result')&&
        Object.keys(reply).length===3,'invalid reply');
      x=verify(reply.result);
      fetched++;
    }
    const bytes=encode(x);
    need((size+=bytes.length)<=8*1024*1024,'collection size');
    install(work,key,bytes);
    return x;
  }
  const bundle=[],proofs=[];
  for(let n=end;n>=1;n--){
    const b=await take('header-'+n+'.json','eth_getBlockByNumber',[hex(n),true],
      x=>block(x,n,expected));
    expected=b.parentHash;
    need((txs+=b.transactions.length)<=29,'too many transactions');
    bundle.push(b);
  }
  need(txs===29,'missing transaction');
  for(const [i,[addr,code]] of roles.entries()){
    const p=await take('account-'+i+'.json','eth_getProof',[addr,[],hex(end)],v=>{
      need(v.address===addr&&v.codeHash===code&&Array.isArray(v.storageProof)&&
        v.storageProof.length===0,'wrong program');
      return select(v,['address','balance','nonce','codeHash','storageHash','accountProof','storageProof']);
    });
    proofs.push(p);
  }
  return {rows:[bundle.reverse(),proofs],fetched};
}

export async function capture(args){
  const [mode,kind,series,fp,rolesFile,root,port]=args;
  need(process.platform==='linux'&&args.length===7&&['body','receipts'].includes(kind)&&
    ['start','resume'].includes(mode)&&/^[1-9][0-9]{3,4}$/.test(port)&&
    +port>=1024&&+port<=65535,'explicit local archive');
  need(root===resolve(root)&&root.length<1800&&!/[\x00-\x1f]/.test(root),'absolute path');
  directory(dirname(root));
  const first=mode==='start';
  if(first)need(!present(root),'destination exists');
  else directory(root);
  need(!present(join(root,'.collected')),'already collected');
  const roles=rolesFrom(rolesFile);
  const check=()=>reference(['match','trial',series,rolesFile,fp,'--local',port]);
  const {end,tip,binding}=await check();
  const options={end,tip,binding,roles};
  const tag=Buffer.from(sum(encode(['caw/diverse-capture/1',kind,series,fp,options]))+'\n');
  storeLocation(root,tag,first);
  const url='http://127.0.0.1:'+port;
  const folder=join(root,'partial');
  if(present(folder))directory(folder);
  let rows,fetched;
  if(kind==='body'){
    ({rows,fetched}=await bodies(url,folder,tag,options));
  }else{
    await retain(folder,options,[reader(url)]);
    const {files}=await collect([retained(folder,options)],options);
    const {blocks,batches,proofs}=unpack(files,170);
    rows=[[...blocks.values()].flat(),[...batches.values()].flat(),proofs];
  }
  const names=kind==='body'?['blocks','proofs']:['blocks','receipts','proofs'];
  const bytes=rows.map(r=>Buffer.concat(r.map(encode)));
  for(let i=0;i<names.length;i++)save(join(root,names[i]+'.ndjson'),bytes[i]);
  const last=await check();
  need(last.tip===tip&&last.binding===binding,'changed source');
  const recorded=names.map(k=>file(join(root,k+'.ndjson')));
  need(bytes.every((b,i)=>b.equals(recorded[i])),'disk changed');
  save(join(root,'.collected'),encode(sum(encode([sum(tag),recorded.map(sum)]))));
  return {scope:'COLLECTION_ONLY',kind,blocks:170,programPaths:4,storageQueries:0,
    ...(kind==='body'?{newFullBlockAndProofReads:fetched}:{}),
    executionChecked:false,recovered:false,selectedNameSent:false,
    independentCustody:false,authenticatedSource:false,publicFinality:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(await capture(process.argv.slice(2)))}catch{
    console.error('INCOMPLETE. Check the separate reference, storage location and ordinary read support.');
    process.exitCode=2;
  }
}
