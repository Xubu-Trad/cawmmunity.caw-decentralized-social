// Private, read-only trial format. Never change the generic Ethereum
// proof verifier to accept the trial's noncanonical retained-zero storage.
import {keccak256Hex} from '../../../../../reference/keccak256.mjs';

export function need(ok,reason) {
  if(!ok)throw Error(reason);
}
export const tuple=(row,n)=>Array.isArray(row)&&row.length===n;
export const hash=b=>keccak256Hex('0x'+b.toString('hex'));
export const concat=(...items)=>Buffer.concat(items);

export function data(s,length) {
  need(typeof s==='string'&&s.length<=2+2*(length??1024)&&/^0x(?:[0-9a-f]{2})*$/.test(s)
    &&(length===undefined||s.length===2+2*length),'data');
  return Buffer.from(s.slice(2),'hex');
}
function minimal(n) {
  if(!n)return Buffer.alloc(0);
  const hex=n.toString(16);
  return Buffer.from((hex.length%2?'0':'')+hex,'hex');
}
export function word(n) {
  need(typeof n==='bigint'&&n>=0n&&n<(1n<<256n),'word range');
  return Buffer.from(n.toString(16).padStart(64,'0'),'hex');
}
export const path=key=>hash(key);
export const mapping=(key,slot)=>data(hash(concat(key,word(slot))),32);

function prefix(base,payload) {
  if(payload.length<=55)return concat(Buffer.from([base+payload.length]),payload);
  const bytes=minimal(payload.length);
  return concat(Buffer.from([base+55+bytes.length]),bytes,payload);
}
export function rlp(x) {
  if(Array.isArray(x))return prefix(192,Buffer.concat(x.map(rlp)));
  need(Buffer.isBuffer(x),'RLP bytes');
  return x.length===1&&x[0]<128?x:prefix(128,x);
}
function compact(path,isLeaf) {
  const odd=path.length%2;
  return Buffer.from(String((isLeaf?2:0)+odd)+(odd?'':'0')+path,'hex');
}
function child(node) {
  const encoded=rlp(node);
  return encoded.length<32?node:data(hash(encoded),32);
}
// Keys are already Keccak(slot), exactly 64 hex nibbles long and sorted.
// Leaves store the encoded scalar as bytes, including 0x80 for a touched zero.
function build(rows,depth,index) {
  const node=subtree(rows,depth,index);
  if(index){
    const bytes=rlp(node);
    // Only the root and externally addressed children occur in a proof.
    if(!depth||bytes.length>=32)index.set(rows[0][0].slice(0,depth),'0x'+bytes.toString('hex'));
  }
  return node;
}
function subtree(rows,depth,index) {
  const first=rows[0][0], last=rows.at(-1)[0];
  if(rows.length===1)return [compact(first.slice(depth),true),rows[0][1]];
  let end=depth;
  while(end<64&&first[end]===last[end])end++;
  need(end<64,'duplicate key');
  if(end>depth)return [compact(first.slice(depth,end),false),child(build(rows,end,index))];
  const node=Array(17).fill(Buffer.alloc(0));
  for(let i=0;i<rows.length;){
    const nibble=rows[i][0][depth];
    let j=i+1;
    while(j<rows.length&&rows[j][0][depth]===nibble)j++;
    node[Number.parseInt(nibble,16)]=child(build(rows.slice(i,j),depth+1,index));
    i=j;
  }
  return node;
}

export function table(cells) {
  return checkedTable(cells);
}

// Optional projector for the offline archive rehearsal only. The receiver
// verifies projected paths with the general Ethereum proof checker. It
// never needs the complete tables and does not trust this helper.
export function tableWitness(cells) {
  const index=new Map();
  const {root,get}=checkedTable(cells,index);
  function proof(slot) {
    const k=path(slot).slice(2),out=[];
    for(let i=0;i<=k.length;i++){
      const entry=index.get(k.slice(0,i));
      if(entry)out.push(entry);
    }
    return {key:'0x'+slot.toString('hex'),value:'0x'+get(slot).toString(16),proof:out};
  }
  return {root,get,proof};
}

function checkedTable(cells,index) {
  need(Array.isArray(cells)&&cells.length<=4096,'cell count');
  let previous='';
  const values=new Map(),rows=[];
  for(const entry of cells) {
    need(tuple(entry,2),'cell');
    const [key,value]=entry;
    data(key,32);
    need(previous<key,'cell order');
    need(typeof value==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(value),'cell quantity');
    previous=key;
    const v=BigInt(value);
    values.set(key,v);
    rows.push([key.slice(2),rlp(minimal(v))]);
  }
  const root=hash(rlp(rows.length?build(rows,0,index):Buffer.alloc(0)));
  return {root,get:key=>values.get(path(key))??0n};
}

const lengths=[32,32,20,32,32,32,256,null,null,null,null,null,null,32,8,null,32,null,null,32];
export function chain(headers,point,end,tip) {
  need(point>=5,'interval');
  return linked(headers,point,end,tip);
}

export function trialHeaders(headers,end,tip) {
  linked(headers,1,end,tip);
  need(end>=5&&headers[0][0]==='0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92','trial genesis');
}

// Separate local reader. Both ends are fixed independently for a range,
// but block times can come from a different operator's own Cancun node.
export function rangeHeaders(headers,end,tip,origin) {
  data(origin,32);
  need(end>=5&&origin!==tip&&BigInt(origin)>0n,'range origin');
  linked(headers,1,end,tip,true);
  need(headers[0][0]===origin,'different local origin');
  return headers[end-1][3];
}

function linked(headers,point,end,tip,variable=false) {
  need(Number.isSafeInteger(point)&&Number.isSafeInteger(end)&&1<=point&&point<=end&&end<=4096
    &&tuple(headers,end-point+1),'interval');
  data(tip,32);
  let wanted=tip,later=1n<<64n;
  for(let i=headers.length-1;i>=0;i--) {
    const row=headers[i];
    need(tuple(row,lengths.length),'Cancun header');
    const fields=row.map((v,j)=>data(v,lengths[j]??undefined));
    const num=j=>{
      const b=fields[j];
      need(b.length<=32&&b[0]!==0,'header quantity');
      return b.length?BigInt(row[j]):0n;
    };
    const time=num(11);
    need(num(8)===BigInt(point+i)&&(variable?time>0n&&time<later:
      time===BigInt(1900000000+point+i)),'header position');
    later=time;
    need(row[1]===hash(rlp([]))&&num(7)===0n&&num(17)===0n&&fields[12].length<=32
      &&num(9)<=1000000000n&&num(10)<=num(9),'trial header');
    num(15);num(18);
    need(hash(rlp(fields))===wanted,'header hash');
    wanted=row[0];
  }
  return headers[0][3];
}
