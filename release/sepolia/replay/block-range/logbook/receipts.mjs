// Verify only the committed part of every supplied receipt. No transaction
// hash, sender, service clock or fee label in a provider response is trusted.
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {data,hash,need,rlp,tuple} from '../state/trie.mjs';

const nibble=(s,i)=>Number.parseInt(s[i],16);
const empty=()=>Buffer.alloc(0);
export const emptyRoot=hash(rlp(empty()));
const q=n=>n?'0x'+n.toString(16):'0x0';
const hex=b=>'0x'+b.toString('hex');
function integer(n){
  const x=n.toString(16);
  return n===0n?empty():Buffer.from((x.length%2?'0':'')+x,'hex');
}
function quantity(x){
  need(typeof x==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(x),'quantity');
  return BigInt(x);
}

// The trial stays capped at 128 receipts. Public historical controls may
// cross 127 and 255. These indices use longer RLP keys with shared prefixes.
export function receiptsRoot(values){
  return indexedRoot(values,128);
}
export function publicReceiptsRoot(values){
  return indexedRoot(values,512);
}
function indexedRoot(values,maximum){
  need(Array.isArray(values)&&values.length<=maximum,'receipt count');
  if(!values.length)return emptyRoot;
  const items=values.map((v,i)=>{
    need(Buffer.isBuffer(v)&&v.length>0&&v.length<=(maximum>128?262144:131072),'encoded receipt');
    return [rlp(integer(BigInt(i))).toString('hex'),v];
  });
  const compact=(p,leaf)=>Buffer.from(((leaf?2:0)+p.length%2).toString(16)+(p.length%2?'':'0')+p,'hex');
  const link=node=>{const bytes=rlp(node);return bytes.length<32?node:data(hash(bytes),32)};
  function node(group,i){
    if(group.length===1)return [compact(group[0][0].slice(i),true),group[0][1]];
    // Collapse the entire common prefix into a single extension. In
    // particular RLP keys 0x820100 through 0x8201ff share several nibbles.
    const key=group[0][0];
    let next=i;
    while(next<key.length&&group.every(([other])=>other[next]===key[next]))next++;
    need(next<key.length,'duplicate index');
    if(next>i)return [compact(key.slice(i,next),false),link(node(group,next))];
    const children=Array.from({length:16},()=>[]);
    for(const item of group)children[nibble(item[0],i)].push(item);
    return [...children.map(c=>c.length?link(node(c,i+1)):empty()),empty()];
  }
  return hash(rlp(node(items,0)));
}

function accumulate(bloom,value){
  const h=data(hash(value),32);
  for(let i=0;i<6;i+=2){
    const bit=h.readUInt16BE(i)&2047;
    bloom[255-(bit>>3)]|=1<<(bit&7);
  }
}

export function inspectRows(header,blockHash,height,rows){
  need(tuple(header,20)&&Array.isArray(rows)&&rows.length<=128,'receipt inventory');
  data(blockHash,32);
  need(Number.isSafeInteger(height)&&height>0&&BigInt(header[8])===BigInt(height),'block number');
  need(hash(rlp(header.map(v=>data(v))))===blockHash,'header identity');
  const gas=header[10]==='0x'?0n:BigInt(header[10]);
  need(gas<=BigInt(header[9]),'gas budget');
  return inspect({gas,transactionsRoot:header[4],receiptsRoot:header[5],bloom:header[6]},
    blockHash,height,rows,false);
}

// Separate public Sepolia profile. Authenticate all 23 fields against a
// retained block hash before applying different cumulative gas rules.
// Never called by the local funded receiver. This is not execution replay.
export function inspectAmsterdam(block,rows,pin){
  need(Number.isSafeInteger(pin.height)&&Number.isSafeInteger(pin.timestamp),'public point');
  data(pin.hash,32);data(pin.stateRoot,32);
  const h=verifySepoliaHeader(block,{hash:pin.hash,number:pin.height,now:pin.timestamp,
    maxAgeSeconds:0,maxFutureSeconds:0});
  need(h.profile==='amsterdam-23'&&h.stateRoot===pin.stateRoot,'public header');
  need(Array.isArray(rows)&&rows.length<=512,'public inventory');
  return inspect({gas:BigInt(block.gasUsed),transactionsRoot:h.transactionsRoot,
    receiptsRoot:h.receiptsRoot,bloom:block.logsBloom},h.hash,h.number,rows,true);
}

function inspect({gas,transactionsRoot,receiptsRoot:claimed,bloom:filter},blockHash,height,rows,amsterdam){
  need((!rows.length)===(gas===0n),'gas budget');
  need((transactionsRoot===emptyRoot)===(!rows.length),'body condition');
  const bloom=Buffer.alloc(256),encoded=[],verified=[];
  let cumulative=0n,events=0,bytes=0;
  for(const [index,receipt] of rows.entries()){
    const {type,status,cumulativeGasUsed,blockNumber,transactionIndex,logsBloom,logs}=receipt;
    need((['0x0','0x1','0x2','0x3'].includes(type)||(amsterdam&&type==='0x4'))&&['0x0','0x1'].includes(status),'transaction profile');
    need(receipt.blockHash===blockHash&&blockNumber===q(height)&&transactionIndex===q(index),'receipt position');
    const used=quantity(cumulativeGasUsed);
    // Geth v1.17.11 tracks receipt gas separately from the block maximum
    // of cumulative execution and state costs on Amsterdam. The exact
    // cumulative bytes still have to reproduce the entire receipt root.
    need(used>cumulative&&used<(1n<<64n)&&(amsterdam||used<=gas),'cumulative gas');
    cumulative=used;
    need(Array.isArray(logs)&&logs.length<=128&&(status==='0x1'||!logs.length),'log inventory');
    const topicsBloom=Buffer.alloc(256),clean=[];
    const entries=logs.map(log=>{
      const {address,topics,data:body}=log;
      need(events<1024&&Array.isArray(topics)&&topics.length<=4,'event bound');
      for(const [key,value] of Object.entries({removed:false,blockHash,blockNumber,transactionIndex,logIndex:q(events)})){
        need(!Object.hasOwn(log,key)||log[key]===value,'log position');
      }
      events++;
      const from=data(address,20),labels=topics.map(x=>data(x,32));
      accumulate(topicsBloom,from);
      for(const label of labels)accumulate(topicsBloom,label);
      need(typeof body==='string'&&body.length<=(amsterdam?262146:32770),'log length');
      const payload=data(body,(body.length-2)/2);
      clean.push({address,topics:topics.slice(),data:body});
      return [from,labels,payload];
    });
    need(hex(topicsBloom)===logsBloom,'receipt bloom');
    for(let i=0;i<bloom.length;i++)bloom[i]|=topicsBloom[i];
    const payload=rlp([integer(BigInt(status)),integer(used),topicsBloom,entries]);
    const value=type==='0x0'?payload:Buffer.concat([Buffer.from([Number(type)]),payload]);
    bytes+=value.length;
    need(bytes<=1048576,'total receipt length');
    encoded.push(value);
    verified.push({type,ok:status==='0x1',logs:clean});
  }
  need((amsterdam||cumulative===gas)&&hex(bloom)===filter&&
    (amsterdam?publicReceiptsRoot:receiptsRoot)(encoded)===claimed,'receipt commitment');
  return verified;
}
