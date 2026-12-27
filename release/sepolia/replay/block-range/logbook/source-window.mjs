// Optional source-side preflight only. A single operator checks a fixed
// local range. The frozen lookup returned below cannot contact that node.
// Nothing here establishes origin, derives a witness card or selects a user.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {checkedHeader,collectRange} from './acquire.mjs';
import {recoverRange,rangeAtStops} from './recover.mjs';
import {anchor,limits,walk,encode} from './range-reader.mjs';

const q=n=>'0x'+n.toString(16);
const proofMethod='eth_getProof',blockMethod='eth_getBlockByNumber';
const id='0xaa36a7';
const hex=v=>typeof v==='string'&&/^0x[0-9a-f]+$/.test(v);
const hash=v=>hex(v)&&v.length===66;

function lines(raw){
  return new TextDecoder('utf8',{fatal:true}).decode(raw).trimEnd().split('\n')
    .map(x=>parseBoundedJson(x,1<<20));
}

// Only return fields the pinned reader needs, never arbitrary extra fields
// supplied by an RPC server, a caller, a receipt or a proof wrapper.
function cleanProof(x,address,keys){
  const {accountProof,codeHash,storageHash,nonce,balance}=x;
  const branch=a=>Array.isArray(a)&&a.length<=65&&a.every(hex);
  need(x.address===address&&branch(accountProof)&&hash(codeHash)&&hash(storageHash)&&
    hex(nonce)&&hex(balance)&&Array.isArray(x.storageProof)&&x.storageProof.length===keys.length,'proof');
  const wanted=new Set(keys);
  const storageProof=x.storageProof.map(({key,value,proof})=>{
    need(hex(key)&&key.length<=66&&wanted.delete('0x'+key.slice(2).padStart(64,'0'))&&
      hex(value)&&branch(proof),'proof keys');
    return {key,value,proof};
  });
  need(!wanted.size,'incomplete proof');
  return {address,codeHash,storageHash,nonce,balance,accountProof,storageProof};
}

// The only index is an exact request the source already made and checked.
// JSON numbers, parameter order, block hashes and requireCanonical are fixed.
const index=(method,params)=>JSON.stringify([method,params]);
function freezeTable(map,info){
  const size=map.size;
  const lookup=raw=>{
    need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=4096,'size');
    const s=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(raw);
    const m=parseBoundedJson(s,4096);
    need(m&&JSON.stringify(m)===s&&Object.keys(m).length===4&&m.jsonrpc==='2.0'&&
      Number.isSafeInteger(m.id)&&m.id>=1&&m.id<=96&&typeof m.method==='string'&&
      Array.isArray(m.params),'single compact read');
    const saved=map.get(index(m.method,m.params));
    need(saved!==undefined,'outside prepared range');
    return Buffer.from('{"jsonrpc":"2.0","id":'+m.id+',"result":'+saved+'}');
  };
  return Object.freeze({lookup,summary:Object.freeze({scope:'LOCAL_SOURCE_CAPACITY_ONLY',
    ...info,requests:size,liveForwarding:false,originAuthenticated:false,independentCustody:false,
    builderOutageProved:false,eligibleForWitness:false,signingEnabled:false,release:false})});
}

// A marked developer practice must never be offered to a holder. Reject
// the two known markers even when they appear only in an earlier block.
// The new unsigned rehearsal needs an explicit opt-in, for the whole range.
const marker=s=>'0x'+Buffer.from(s).toString('hex');
const practices=new Set(['CAW/DERIVED-PRACTICE/1','CAW-PRACTICE-UNSIGNED-1'].map(marker));
const local=marker('CAW/OFFLINE-UNSIGNED/1');
export function checkOrigin(block,paired){
  const value=block?.extraData;
  need(typeof value==='string'&&!practices.has(value)&&
    (value===local)===paired,'wrong source profile');
}

export async function prepareWindow({parent,roles,first,earlier,end,tip,paired=false},rpc,phase=()=>{}){
  phase('LOCAL_INPUTS');
  need(typeof paired==='boolean'&&(!paired||first===20&&end===30),'paired trial stops');
  const opts=limits(String(end),parent,roles);
  need(Number.isSafeInteger(first)&&first>=5&&Number.isSafeInteger(end)&&first<end&&
    hash(earlier)&&hash(tip)&&earlier!==tip&&BigInt(earlier)&&BigInt(tip),'source stops');
  const map=new Map();
  let total=0;
  function keep(method,params,result){
    const key=index(method,params),encoded=JSON.stringify(result);
    const n=Buffer.byteLength(encoded);
    need(!map.has(key)&&n>0&&n<=(1<<20)-64&&(total+=n)<=56*1024*1024,'window bounds');
    map.set(key,encoded);
  }
  const source=async(method,params)=>{
    const value=await rpc(method,params);
    if(method===blockMethod)checkOrigin(value,paired);
    return method===proofMethod?cleanProof(value,params[0],params[1]):value;
  };
  phase('RECEIPTS_AND_HEADERS');
  const {files}=await collectRange([source],{...opts,tip});
  phase('PROGRAM_PATHS');
  const pins=anchor(opts,files[0],files[2]);
  need(pins.tip===tip,'different last block');
  const history=recoverRange(files,pins),headers=lines(files[0]);
  phase('EARLIER_POINT');
  need(headers[first-1].hash===earlier,'earlier stop does not belong');
  phase('WRITER_TRANSFER');
  const changes=history.changes.filter(x=>x.funded&&x.writerAtPriorEpoch);
  need(changes.some(c=>['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n)),
    'no eligible funded writer transfer');
  const heights=[...new Set(changes.flatMap(c=>[c.height-1,c.height]).concat(end))].sort((a,b)=>a-b);
  need(heights.length<=8&&first<=heights[0],'outside transfer window');
  const {views}=rangeAtStops(files,pins,heights);
  keep('eth_chainId',[],id);
  for(const h of headers)keep(blockMethod,[h.number,false],h);
  for(const rows of lines(files[1]))keep('eth_getBlockReceipts',[rows[0].blockNumber],rows);
  for(const p of lines(files[2]))keep(proofMethod,[p.address,[],q(end)],p);
  let extra=0;
  for(const h of heights){
    phase(h===end?'TERMINAL_PROOF':'TRANSFER_PROOF');
    const view=views.get(h);
    const at={...history,headers:history.headers.slice(0,h),tip:view.head,end:h,views:new Map([[h,view]])};
    const answers=[];
    let bytes=0;
    for(let stage=1;stage<=3;stage++){
      const step=walk(at,answers);
      if(step.complete)break;
      need(stage<=2&&step.stage===stage&&step.ask.length>0,'missing state paths');
      for(const {method,params} of step.ask){
        const [address,keys,block]=params;
        need(method===proofMethod&&history.roles.includes(address)&&keys.length>=1&&keys.length<=16&&
          block.blockHash===view.head&&block.requireCanonical===true&&answers.length<96,'group');
        const answer=await source(method,params);
        const size=encode(answer).length;
        need(size<=192<<10&&(bytes+=size)<=8<<20,'proof budget');
        keep(method,params,answer);
        answers.push(answer);
      }
    }
    if(h!==end)need((extra+=bytes)<=32<<20,'supplement budget');
  }
  // Recheck both stops after the last read. Do not keep the RPC callback
  // in the lookup closure. There is no pass-through or fallback on a miss.
  phase('SOURCE_RECHECK');
  need(await rpc('eth_chainId',[])===id,'source changed');
  for(const [h,expected] of [[first,earlier],[end,tip]]){
    const header=await rpc(blockMethod,[q(h),false]);
    checkedHeader(header,expected,h,1n<<64n,opts.origin);
  }
  phase('LOCAL_ONLY');
  return freezeTable(map,{blocks:end,proofHeights:heights.length,transfers:changes.length,
    unsignedRehearsal:paired,signedTransactionHistoryProved:false});
}
