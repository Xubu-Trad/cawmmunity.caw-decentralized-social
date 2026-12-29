// An opt-in local format. Keep all five-file and older custody paths distinct.
// The Go decoder runs from a holder build in the read-only room. It receives
// only the RLP bytes, never the selector, pins, site data or a wallet.
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
import {need,hash,data} from '../state/trie.mjs';
import {inspectRows,receiptsRoot} from './receipts.mjs';
import {ordinary} from '../state/pieces.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {unpack} from './recover.mjs';
import {rebuild,openParts,settings,one,put,pin,bytes,encode,digest} from './range-reader.mjs';

const q=n=>'0x'+n.toString(16);
const address=x=>typeof x==='string'&&/^0x[a-f0-9]{40}$/.test(x);
function quantity(s,limit=256n){
  need(typeof s==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(s)&&BigInt(s)<(1n<<limit),'integer');
  return BigInt(s);
}

export function decoded(binary,raw){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8<<20,'body budget');
  const p=spawnSync(binary,[],{input:raw,maxBuffer:24<<20,killSignal:'SIGKILL',timeout:120000,
    env:{GOMAXPROCS:'2',GOMEMLIMIT:'384MiB',GOTRACEBACK:'none'}});
  need(p.status===0&&!p.signal&&!p.stderr.length,'body reader');
  // This is the trusted helper's bounded JSON encoding, never supplier JSON.
  return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(p.stdout));
}

function position(b,index,p,row,prior,seen,nonces){
  need([0,1,2].includes(p.Type)&&q(p.Type)===row.type&&p.Hash===b.transactions[index]&&
    address(p.Payer)&&(p.Target===''||address(p.Target)),'body position');
  need(typeof p.Raw==='string'&&p.Raw.length<=262146&&p.Raw.length>=4,'envelope length');
  const tx=data(p.Raw,(p.Raw.length-2)/2);
  need((p.Type===0?tx[0]>=192:tx[0]===p.Type)&&hash(tx)===p.Hash&&!seen.has(p.Hash),
    'envelope hash or repetition');
  seen.add(p.Hash);
  const nonce=quantity(p.Nonce,64n),prev=nonces.get(p.Payer);
  need(prev===undefined||nonce===prev+1n,'payer nonce gap');
  nonces.set(p.Payer,nonce);
  const max=quantity(p.FeeCap),tip=quantity(p.Tip),base=BigInt(b.baseFeePerGas);
  const used=BigInt(row.cumulativeGasUsed)-prior;
  need(used>0n&&used<=quantity(p.Gas,64n)&&max>=tip&&max>=base&&
    (p.Type===2||max===tip),'fee fields');
  const price=max<base+tip?max:base+tip;
  // A client may keep RPC labels. Never use them to construct a result.
  const labels={from:p.Payer,to:p.Target||null,transactionHash:p.Hash,gasUsed:q(used),effectiveGasPrice:q(price)};
  for(const [k,v] of Object.entries(labels))need(!Object.hasOwn(row,k)||row[k]===v,'contradictory receipt label');
  for(const l of row.logs)need(!Object.hasOwn(l,'transactionHash')||l.transactionHash===p.Hash,'log label');
  quantity(p.Value);
  return {tx,record:{height:Number(b.number),index,hash:p.Hash,block:b.hash,type:p.Type,
    networkPayer:p.Payer,contractOrDestination:p.Target||null,nonce:p.Nonce,
    valueOfferedWei:p.Value,ok:row.status==='0x1',gasUsed:String(used),
    priceWei:String(price),networkChargeWei:String(used*price)}};
}

// Caller has already checked all headers back to the outside parent,
// the program identities, activity, terminal slots and complete account set.
export function link(parts,end,opened){
  need(Array.isArray(opened)&&opened.length===end,'full body coverage');
  const {blocks}=unpack([parts[1]],end),{batches}=unpack([parts[2]],end);
  const seen=new Set(),nonces=new Map(),entries=[];
  for(let i=0;i<end;i++){
    const c=opened[i],n=i+1,head=blocks.get(n),groups=batches.get(n);
    need(head?.length===1&&(!groups||groups.length===1),'unambiguous inventory');
    const b=head[0],rows=groups?.[0]??[],h=ordinary(b);
    need(c.Number===n&&c.Block===b.hash&&c.Parent===b.parentHash&&
      c.Root===h[4]&&c.ReceiptRoot===h[5]&&Array.isArray(c.Packets)&&
      c.Packets.length===rows.length&&rows.length===b.transactions.length,'body or receipt mismatch');
    inspectRows(h,c.Block,n,rows);
    let prior=0n;
    const signed=rows.map((r,j)=>{
      const {tx,record}=position(b,j,c.Packets[j],r,prior,seen,nonces);
      prior=BigInt(r.cumulativeGasUsed);
      entries.push(record);
      return tx;
    });
    need(receiptsRoot(signed)===h[4],'ordered signed bytes');
  }
  return entries;
}

export function apply(book,entries){
  const positions=new Map(entries.map(p=>[p.height+'/'+p.index,p]));
  function attach(e){
    const p=positions.get(e.height+'/'+(e.receiptIndex??e.index));
    need(p?.ok&&(!e.blockHash||p.block===e.blockHash),'unmatched successful event');
    return {...e,network:p};
  }
  need(entries.length===book.report.receiptCount&&entries.filter(p=>!p.ok).length===book.report.reverted,
    'all outcomes');
  const report={...book.report,transactionAssociation:true,transactionReplay:false,
    networkPayers:new Set(entries.map(p=>p.networkPayer)).size,
    networkChargeWei:String(entries.reduce((a,p)=>a+BigInt(p.networkChargeWei),0n)),
    signaturesChecked:entries.length,bodyBlocks:book.report.blocks};
  const full={...book,report,events:book.events.map(attach),changes:book.changes.map(attach),network:entries};
  return {report,full,select:x=>({...x,report,changes:x.changes.map(attach),activity:{...x.activity,
    incoming:x.activity.incoming.map(attach),outgoing:x.activity.outgoing.map(attach)}})};
}

export function associated(parts,options,round,outside,raw,inspector){
  const old=rebuild(parts,options,round,outside);
  const entries=link(parts,options.end,decoded(inspector,raw));
  const {report,full,select}=apply(old.book,entries);
  const receipt={schema:'caw/linked-range-receipt/1',reference:outside,
    five:bytes(encode(old.receipt)),body:bytes(raw),result:digest(['caw/linked-range/1',round,full])};
  return {report,book:full,receipt,blockTimes:old.blockTimes,byName:s=>select(old.byName(s))};
}

export function read([mode,n,parent,roles,round,outside,folder,receipt,...rest]){
  need(Object.values(networkInterfaces()).flat().every(i=>i.internal)&&
    ['seal','check','all','one'].includes(mode)&&
    ((mode==='all'&&rest.length===2)||rest.length===(['all','one'].includes(mode)?1:0)),'room');
  const s=associated(openParts(folder),settings(n,parent,roles),pin(round),pin(outside),
    one('/bodies.rlp',8<<20),'/inspect');
  const expected=encode(s.receipt);
  if(mode==='seal')put(receipt,expected);
  else{
    need(one(receipt,1024).equals(expected),'linked receipt');
    if(mode!=='check'){
      const output=mode==='one'?s.byName(selection()):s.book;
      const rendered=JSON.stringify(output).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
        c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
      need(Buffer.byteLength(rendered)<1<<20,'output bound');
      put(rest[0],Buffer.from(rendered+'\n'));
      if(mode==='all'&&rest.length===2)put(rest[1],encode(s.blockTimes));
    }
  }
  return s.report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(read(process.argv.slice(2)))}
  catch{console.error('INCOMPLETE. Check retained signed bodies, receipts and outside pins.');process.exitCode=2}
}
