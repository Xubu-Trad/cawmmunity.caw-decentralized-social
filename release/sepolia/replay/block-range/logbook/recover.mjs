// Unprivileged receiver for ordinary retained block, receipt and account
// responses. No installer, wallet, full transaction, CAW website or RPC client.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {data,hash,need,rangeHeaders,trialHeaders} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {input,privateResult,selection} from '../state/state.mjs';
import {inspectRows,emptyRoot} from './receipts.mjs';
import {Ledger} from './ledger.mjs';

export const flags={transactionReplay:false,transactionAssociation:false,publicFinality:false,
  initialTrustEstablished:false,independentCustody:false,signingAuthorityRecovered:false};
export const bindingOf=pairs=>createHash('sha256').update(JSON.stringify(['caw/local-storage/1',pairs])).digest('hex');
const fmt=n=>'0x'+n.toString(16);
function bucket(byHeight,n,record){
  const items=byHeight.get(n)??[];
  need(items.length<4,'too many alternatives');
  items.push(record);byHeight.set(n,items);
}
function height(v,end){
  const n=Number(v);
  need(Number.isSafeInteger(n)&&n>=1&&n<=end&&v===fmt(n),'height range');
  return n;
}

export function unpack(buffers,end){
  need(Number.isSafeInteger(end)&&end>=5&&end<=4096,'boundary');
  need(Array.isArray(buffers)&&buffers.length>0&&buffers.length<=64,'input files');
  const blocks=new Map(),batches=new Map(),proofs=[];
  let size=0,lines=0;
  for(const raw of buffers){
    need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8*1024*1024,'source size');
    size+=raw.length;need(size<=32*1024*1024,'source total');
    const body=new TextDecoder('utf8',{fatal:true}).decode(raw);
    for(const line of body.split(/\r?\n/)){
      if(!line)continue;
      need(++lines<=16384,'row limit');
      let item=parseBoundedJson(line);
      need(item&&typeof item==='object','result');
      if(Object.hasOwn(item,'jsonrpc')||Object.hasOwn(item,'result')){
        need(item.jsonrpc==='2.0'&&Object.hasOwn(item,'result')&&
          Object.keys(item).every(k=>['id','jsonrpc','result'].includes(k)),'RPC envelope');
        item=item.result;
      }
      need(item&&typeof item==='object','no RPC error');
      if(Array.isArray(item)){
        // A bare empty result carries no height. Empty receipt sets are
        // established from the header itself, including gas and bloom.
        if(item.length)bucket(batches,height(item[0].blockNumber,end),item);
      }else if(Object.hasOwn(item,'number')){
        bucket(blocks,height(item.number,end),item);
      }else{
        need(Array.isArray(item.accountProof)&&proofs.length<16,'proof set');
        proofs.push(item);
      }
    }
  }
  return {blocks,batches,proofs};
}

function first(rows,attempt,reason){
  for(const row of rows??[]){
    try{return attempt(row)}catch{/* This candidate does not open the selected commitment. */}
  }
  throw Error('missing valid '+reason);
}

// Authenticate the four programs under the terminal header. The pin must
// come from outside these files. Do not accept a provider's proposed roles.
function programPairs(proofs,stateRoot,binding){
  need(typeof binding==='string'&&/^[a-f0-9]{64}$/.test(binding),'program pin');
  const found=new Map();
  for(const proof of proofs){
    try{
      const v=inspectEthereumStateProof(proof,{address:proof.address,storageKeys:[],stateRoot});
      if(v.proofVerified&&v.accountExists&&v.codeHash!==hash(Buffer.alloc(0))){
        found.set(v.address,v.codeHash);
      }
    }catch{/* Do not let a spare wrong proof satisfy a role. */}
  }
  need(found.size===4,'missing valid four program paths');
  function ordered(prefix,remaining){
    if(!remaining.length)return bindingOf(prefix)===binding?prefix:null;
    for(const x of remaining){
      const p=ordered([...prefix,x],remaining.filter(y=>y!==x));
      if(p)return p;
    }
  }
  const result=ordered([],[...found.entries()]);
  need(result,'program order');
  return result;
}
export function programs(proofs,stateRoot,binding){
  return programPairs(proofs,stateRoot,binding).map(p=>p[0]);
}

export function recover(buffers,options){
  return replay(buffers,options,false);
}

// Additional path limited to these two small rehearsals. Ordinary recover()
// keeps its sixteen-height cap. Reject oversized profiles before retaining views.
export function allTrialViews(buffers,{end,tip,binding}){
  need(end===12||end===170,'two rehearsal formats only');
  const points=Array.from({length:end-4},(_,i)=>i+5);
  return replay(buffers,{end,tip,binding,points,includeActivity:true,includePrograms:true},true);
}

// Record the values at the transfer instruction, even when other receipts
// share its block. These amounts come from the replay. Storage is compared
// separately at the last block only. Direct and rewards are cumulative.
class RangeLedger extends Ledger {
  changes=[];
  shift(id,old,next,n){
    const account=this.names.get(id);
    const read=()=>{
      const pending=this.distribution.pending(account);
      return [account.liquid+pending,account.stake,account.direct,account.realized+pending,pending].map(String);
    };
    const before=account&&read(),epoch=account?.epoch;
    super.shift(id,old,next,n);
    if(!account||old===next)return;
    const after=read();
    need(account.epoch===epoch+1n&&account.owner===next&&before.every((x,i)=>x===after[i]),'value changed');
    const [credit,stake,direct,rewards,pending]=after;
    this.changes.push({height:n,index:this.position,token:id,from:old,to:next,epoch:String(account.epoch),
      credit,stake,direct,rewards,pending,posts:account.posts.length,
      funded:BigInt(credit)+BigInt(stake)>0n,writerAtPriorEpoch:account.posts.some(p=>
        p.Writer===old&&p.Epoch===String(epoch)&&p.Block<=n)});
  }
}

export function recoverRange(buffers,{end,tip,binding,origin}){
  data(origin,32);
  return replay(buffers,{end,tip,binding,points:[end],includeActivity:true,includePrograms:true},false,origin);
}

// Additional receipt snapshots, without implying a storage observation at
// an earlier height. Preserve the existing single-height reader and its caps.
export function rangeAtStops(buffers,{end,tip,binding,origin},points){
  data(origin,32);
  need(Array.isArray(points)&&points.length>=2&&points.length<=8&&points.at(-1)===end,
    'bounded historical stops ending at the outside tip');
  return replay(buffers,{end,tip,binding,points,includeActivity:true},false,origin);
}

function replay(buffers,{end,tip,binding,points,includeActivity=false,includePrograms=false},full,anchor){
  data(tip,32);
  const {blocks,batches,proofs}=unpack(buffers,end);
  need(Array.isArray(points)&&points.length>0&&(full||points.length<=16)&&
    points.every((v,i)=>Number.isSafeInteger(v)&&v>=5&&v<=end&&(!i||points[i-1]<v)),'points');
  let wanted=tip,gas=0n,count=0;
  const headers=Array(end),claims=Array(end);
  for(let n=end;n>=1;--n){
    const header=first(blocks.get(n),b=>{
      need(b.hash===wanted,'fork');
      return ordinary(b);
    },'block '+n);
    headers[n-1]=header;claims[n-1]=wanted;wanted=header[0];
  }
  if(anchor!==undefined)rangeHeaders(headers,end,tip,anchor);
  else trialHeaders(headers,end,tip);
  const pairs=programPairs(proofs,headers.at(-1)[3],binding);
  const roles=pairs.map(p=>p[0]);
  const book=anchor===undefined?new Ledger(roles):new RangeLedger(roles),views=new Map(),events=[];
  for(let i=0;i<end;i++){
    const h=headers[i],n=i+1;
    need(h[16]===emptyRoot,'withdrawals');
    const choices=batches.get(n)??[];
    const rows=first(choices.length?choices:[[]],r=>inspectRows(h,claims[i],n,r),'receipts '+n);
    need(n>4||rows.length===1,'creation schedule');
    if(h[10]!=='0x')gas+=BigInt(h[10]);
    need(gas<=500000000n,'gas budget');
    for(const [index,row] of rows.entries()){
      need(row.type!=='0x3','blob receipt');
      if(anchor!==undefined)book.position=index;
      const social=book.apply(n,row);
      if(full)need(count<29&&book.names.size<=2&&book.sequence<=3&&book.owners.length<=3&&
        book.balances.size<=16&&book.actions<=14,'outside custody profile');
      if(includeActivity&&social)
        events.push({height:n,blockHash:claims[i],receiptIndex:index,...social});
      count++;
    }
    if(points.includes(n))views.set(n,{...book.snapshot(),head:claims[i],gas:Number(gas)});
  }
  return {end,tip,binding,roles,headers,views,receipts:count,
    ...(anchor===undefined?{}:{origin:anchor,changes:book.changes}),...(includePrograms?{pairs}:{}),...(includeActivity?{events}:{})};
}

export function selected(history,point,name){
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name),'name');
  const v=history.views.get(point),token=hash(Buffer.from(name));
  const account=v?.records.get(token);
  need(account,'unknown name at height');
  return {scope:'LOCAL_RECEIPT_HISTORY_ONLY',point,end:history.end,head:v.head,
    allReceipts:history.receipts,receiptsThroughPoint:v.receipts,failedThroughPoint:v.reverted,
    account,transfers:v.transfers.filter(t=>t.ID===token),pool:v.pool,walletTokens:v.walletTokens,
    aggregate:{names:v.records.size,posts:v.posts,creditedDeposits:v.deposited,withdrawn:v.withdrawn,
      surplus:v.surplus,transfers:v.moves,applied:v.applied},
    terminalProgramProofs:4,accountStorageCompared:false,walletNonceRecovered:false,...flags};
}

export function argumentsFor(point,end,tip,binding,paths){
  need([point,end].every(s=>/^[1-9][0-9]{0,3}$/.test(s))&&paths.length>0&&paths.length<=64,'arguments');
  let bytes=0;
  const buffers=paths.map(path=>{
    const raw=input(path);bytes+=raw.length;
    need(bytes<=32*1024*1024,'total bytes');return raw;
  });
  return recover(buffers,{end:Number(end),tip,binding,points:[Number(point)]});
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [point,end,tip,binding,...paths]=process.argv.slice(2);
    const hist=argumentsFor(point,end,tip,binding,paths);
    privateResult(selected(hist,Number(point),selection()));
  }catch(err){
    // Never include RPC bodies, names, file paths or parser exceptions.
    const message=String(err?.message);
    const visible=/^(missing valid (?:block [0-9]+|receipts [0-9]+|four program paths)|program order|unknown name at height)$/.test(message);
    console.error('INCOMPLETE. '+(visible?message:'Check the pinned local history, four program proofs and selected point.'));
    process.exitCode=2;
  }
}
