// Offline inventory join. The named account is chosen only after joining.
// Never store authorization data or accept the header's own reported hash as a pin.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {data,hash,need,tuple,rlp} from './trie.mjs';
import {readState,restoreFrame} from './read.mjs';
import {input,privateResult,selection} from './state.mjs';

const fields=['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot','receiptsRoot',
  'logsBloom','difficulty','number','gasLimit','gasUsed','timestamp','extraData','mixHash','nonce',
  'baseFeePerGas','withdrawalsRoot','blobGasUsed','excessBlobGas','parentBeaconBlockRoot'];
const numbers=new Set([7,8,9,10,11,15,17,18]);
const encode=v=>Buffer.from(JSON.stringify(v)+'\n');
const packed=rows=>Buffer.concat(rows.map(encode));
const hex32=v=>typeof v==='string'&&/^0x[0-9a-f]{64}$/.test(v);
function quantity(v) {
  need(typeof v==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(v),'quantity');
  const s=v.slice(2);
  return s==='0'?'0x':'0x'+(s.length%2?'0':'')+s;
}
function headerHash(fields) {
  need(tuple(fields,20),'fields');
  return hash(rlp(fields.map(v=>data(v))));
}
export function ordinary(row) {
  if(row.jsonrpc!==undefined){
    need(row.jsonrpc==='2.0'&&Object.hasOwn(row,'result')&&!Object.hasOwn(row,'error'),'rpc');
    row=row.result;
  }
  need(tuple(row.uncles,0)&&tuple(row.withdrawals,0)&&Array.isArray(row.transactions)
    &&row.transactions.length<=128&&row.transactions.every(hex32),'hash-only blocks');
  need(['requestsHash','blockAccessListHash','slotNumber'].every(k=>row[k]==null),'fork');
  const header=fields.map((k,i)=>numbers.has(i)?quantity(row[k]):row[k]);
  need(headerHash(header)===row.hash,'block hash');
  return header;
}

export function split(raw){
  const v=JSON.parse(raw.toString('utf8'));
  need(tuple(v,5)&&v[0]==='caw/local-storage/1'&&encode(v).equals(raw),'frame');
  const [,headers,nodes,accounts,entries]=v;
  // Splitting is a format conversion only. No claim about these bytes until read.
  return {
    headers:packed(headers.map(h=>['header',h])),
    state:encode(['state',nodes,accounts]),
    posts:packed(entries.map((entry,i)=>['post',i+1,entry]))
  };
}

// Read a mixture of storage captures, publication candidates, and bare or
// wrapped responses from eth_getBlockByNumber(n,false). No network here.
// Parsing and selecting by claimed header hashes is not yet verification. Both
// readers subsequently call chain() and require all four proven programs.
export function collectParts(rawParts,pins){
  const {point,end,tip}=pins;
  need(Number.isSafeInteger(point)&&Number.isSafeInteger(end)&&5<=point&&point<=end&&end<=4096
    &&hex32(tip),'interval');
  const copies=[],posts=new Map(),available=new Map();
  let bytes=0,lines=0;
  function add(header){
    const id=headerHash(header);
    available.set(id,header);
  }
  for(const raw of rawParts){
    need(Buffer.isBuffer(raw)&&raw.length<=8*1024*1024&&(bytes+=raw.length)<=32*1024*1024,'parts bound');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
    for(let start=0;start<text.length;){
      need(++lines<=16384,'record count');
      const j=text.indexOf('\n',start), stop=j===-1?text.length:j;
      const line=text.slice(start,stop).replace(/\r$/,'');
      start=stop+1;
      if(!line)continue;
      const v=JSON.parse(line);
      if(!Array.isArray(v)){
        need(v&&typeof v==='object','header record');
        add(ordinary(v));
      }else{
        need(line===JSON.stringify(v),'canonical part');
        if(v[0]==='state'&&tuple(v,3)){
          need(copies.length<4,'storage copies');
          copies.push(v.slice(1));
        }else if(v[0]==='header'&&tuple(v,2)){
          add(v[1]);
        }else if(v[0]==='post'&&tuple(v,3)){
          const i=v[1];
          need(Number.isInteger(i)&&i>=1&&i<=2048,'sequence');
          if(!posts.has(i))posts.set(i,[]);
          need(posts.get(i).length<8,'body copies');
          posts.get(i).push(v[2]);
        }else throw Error('part type');
      }
    }
  }
  let desired=tip;
  const chain=[];
  for(let h=end;h>=point;h--){
    const header=available.get(desired);
    need(header,'missing header '+h);
    chain.push(header);
    desired=header[0];
  }
  return {headers:chain.reverse(),copies,posts};
}

export function recover(rawParts,pins){
  const {headers,copies,posts}=collectParts(rawParts,pins);
  return restoreFrame(headers,copies,posts,pins);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [action,...args]=process.argv.slice(2);
    if(action==='split'){
      need(args.length===2,'usage');
      const pieces=split(input(args[0]));
      mkdirSync(args[1],{mode:0o700});
      for(const [key,bytes] of Object.entries(pieces)){
        if(bytes.length)writeFileSync(join(args[1],key+'.ndjson'),bytes,{flag:'wx',mode:0o600});
      }
      console.log('SPLIT ONLY. Verify with your separately held pins.');
    }else{
      const [p,n,tip,binding,...files]=args;
      need(action==='read'&&[p,n].every(x=>/^[1-9][0-9]{0,3}$/.test(x))&&files.length&&files.length<=64,'arguments');
      const pins={point:Number(p),end:Number(n),tip,binding};
      const packet=recover((function*(){for(const file of files)yield input(file)})(),pins);
      privateResult(readState(packet,{...pins,name:selection()}));
    }
  }catch(e){
    const safe=/^missing (header|storage at|publication) [0-9]{1,4}$/.test(e.message);
    console.error('INCOMPLETE. '+(safe?e.message:'Check archive pieces, independent pins and selected name.'));
    process.exitCode=1;
  }
}
