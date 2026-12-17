// Follow ahdmesh's two disclosures separately from the replacement series.
// https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/86#issuecomment-7788855471
// https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/86#issuecomment-7789501990
// This deliberately uses no ethers, application client, RPC, or supplied roots
// in the computation. Hex strings inside the encoder have no "0x" prefix.
import {keccak256Hex} from '../../../reference/keccak256.mjs';

const hash=hex=>keccak256Hex('0x'+hex).slice(2);
const lengths=[1,2,27,28,29,30,31,32,55,56,127,128,255,256];
export const counts=Object.freeze([1,2,3,16,17,127,128,129,255,256,257,4095,4096]);
const byte=v=>v.toString(16).padStart(2,'0');
function integer(n){
  if(!n)return '';
  const raw=n.toString(16);
  return raw.length%2?'0'+raw:raw;
}
function pack(content,list=false){
  const n=content.length/2;
  if(!list&&n===1&&parseInt(content,16)<128)return content;
  const prefix=list?192:128;
  if(n<56)return byte(prefix+n)+content;
  const size=integer(n);
  return byte(prefix+55+size.length/2)+size+content;
}

// The RLP encodings of distinct integer indices are prefix free. An inline
// child is already a list, so its bytes must not be wrapped a second time.
export function indexRoot(values){
  if(!Array.isArray(values)||values.length<1||values.length>4096)throw Error('unsupported entry count');
  const items=[];
  for(let i=0;i<values.length;i++){
    const v=values[i];
    if(typeof v!=='string'||v.length>514||!/^0x(?:[a-f0-9]{2})+$/.test(v))throw Error('invalid vector');
    items.push([pack(integer(i)),v.slice(2)]);
  }
  const path=(rest,kind)=>pack((rest.length%2?kind+1:kind).toString(16)+(rest.length%2?'':'0')+rest);
  const child=encoded=>encoded.length<64?encoded:pack(hash(encoded));
  function encode(rows,depth){
    if(rows.length===1)return pack(path(rows[0][0].slice(depth),2)+pack(rows[0][1]),true);
    let split=depth;
    const first=rows[0][0];
    while(split<first.length&&rows.every(([key])=>key[split]===first[split]))split++;
    if(split>depth)return pack(path(first.slice(depth,split),0)+child(encode(rows,split)),true);
    const buckets=Array.from({length:16},()=>[]);
    for(const row of rows)buckets[parseInt(row[0][depth],16)].push(row);
    const fields=buckets.map(set=>set.length?child(encode(set,depth+1)):'80');
    return pack(fields.join('')+'80',true);
  }
  return '0x'+hash(encode(items,0));
}
const domain=Array.from('CAW-PR86-R02-V09',c=>byte(c.charCodeAt(0))).join('');
export function generate(name,i){
  if(!Number.isInteger(i)||i<0||i>4096)throw Error('index');
  if(name==='original')return '0x'+Array.from({length:lengths[i%14]},(_,j)=>byte((73*i+13*j)%256)).join('');
  if(name==='replacement')return '0x'+byte(i%251).repeat(1+i%64);
  if(name==='additional')return keccak256Hex('0x'+domain+i.toString(16).padStart(8,'0'));
  throw Error('unrecognized series');
}
export function compute(){
  const series={};
  for(const name of ['original','replacement','additional']){
    const data=Array.from({length:4097},(_,i)=>generate(name,i));
    const roots=series[name]={};
    for(const count of counts)roots[count]=indexRoot(data.slice(0,count));
    for(const boundary of [0,4097]){
      let stopped=false;
      try{indexRoot(data.slice(0,boundary))}catch(e){stopped=e.message==='unsupported entry count'}
      if(!stopped)throw Error('count boundary');
    }
  }
  return series;
}
export function checkSeries(series,original,replacement){
  for(const [values,source] of [[series.original,original],[series.replacement,replacement]]){
    if(Object.keys(source).length!==counts.length)throw Error('reference counts');
    for(const n of counts){
      if(values[n]!==source[n])throw Error('comparison at '+n);
    }
  }
  for(const n of counts){
    if((series.original[n]===series.replacement[n])!==(n===1))throw Error('attribution');
  }
  return {originalMatches:13,replacementMatches:13,additionalComputed:13,
    additionalReviewerDigestTableSupplied:false,sharedCounts:[1],rejectedCounts:[0,4097]};
}
