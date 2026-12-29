// A private list of the exact ordinary rows retained before a loss.
// There is no name input, provider, secret sharing or new trust root here.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {names,encode,bytes,digest} from './range-reader.mjs';

export const limit=1<<20;
export const size=i=>i===0?64:8<<20;
const rows=[1,4096,4096,4,96,96];
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&!/^0+$/.test(x);
const number=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).join(' ')===keys;
const schema='caw/ordinary-repair/1';
function read(raw,n){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=n,'response size');
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw);
  const item=parseBoundedJson(text,n);
  need(encode(item).equals(raw),'compact response with one LF required');
  return item;
}
export function plan(receipt,pin){
  need(hash(pin)&&bytes(receipt)===pin,'separate original receipt pin');
  const r=read(receipt,2048);
  need(hash(r.reference)&&hash(r.result),'receipt fields');
  if(r.schema==='caw/local-range-receipt/1'){
    need(exact(r,'schema reference backup result')&&hash(r.backup),'ordinary profile');
    return {files:[...names],pin,expected:r.backup};
  }
  need(exact(r,'schema policy reference round parent heights history archive bodies result')&&
    r.schema==='caw/two-proof-seal/1'&&r.policy==='paths'&&hash(r.history)&&hash(r.archive)&&hash(r.round)&&
    typeof r.parent==='string'&&r.parent.startsWith('0x')&&hash(r.parent.slice(2))&&
    (r.bodies===null||hash(r.bodies))&&['[11,12]','[97,170]'].includes(JSON.stringify(r.heights)),
    'unknown receipt or incompatible policy');
  return {files:[...names.slice(0,4),...r.heights.map(h=>'slots-'+h+'.ndjson')],pin,expected:r.archive};
}
function match(parts,source){
  need(parts.length===source.files.length,'part count');
  const f=source.files.map((name,i)=>{
    const raw=parts[i];
    need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=size(i),'original bytes');
    return [name,raw.length,bytes(raw)];
  });
  need(digest(parts.length===5?['caw/held-range/1',f]:f)===source.expected,'saved file digest mismatch');
}
function* items(buf,i){
  need(Buffer.isBuffer(buf)&&buf.length<=size(i),'oversize file');
  let count=0;
  for(let pos=0;pos<buf.length;){
    const end=buf.indexOf(10,pos);
    need(end>=pos&&++count<=rows[i],'missing separator or too many rows');
    const value=read(buf.subarray(pos,end+1),limit);
    const wrapped=value!==null&&typeof value==='object'&&Object.hasOwn(value,'jsonrpc');
    if(wrapped)need(i!==0&&exact(value,'jsonrpc id result')&&value.jsonrpc==='2.0'&&number(value.id),
      'unexpected RPC envelope');
    const payload=wrapped?value.result:value;
    need(payload!==null&&payload!==undefined,'empty result');
    yield {payload,id:wrapped?value.id:null,key:bytes(encode(payload))};
    pos=end+1;
  }
}
export function index(source,parts){
  match(parts,source);
  const layout=parts.map((buf,i)=>{
    const order=[...items(buf,i)].map(({key,id})=>[key,id]);
    need(order.length&&new Set(order.map(r=>r[0])).size===order.length,'ambiguous retained row');
    return order;
  });
  const raw=encode({schema,receipt:source.pin,layout});
  need(raw.length<=limit,'index limit');
  return raw;
}

export function layoutFor(source,raw,pin){
  need(hash(pin)&&pin!==source.pin&&bytes(raw)===pin,'independent index pin');
  const data=read(raw,limit);
  need(exact(data,'schema receipt layout')&&data.schema===schema&&data.receipt===source.pin&&
    Array.isArray(data.layout)&&data.layout.length===source.files.length,'index or round');
  for(const [i,table] of data.layout.entries()){
    need(Array.isArray(table)&&table.length>=1&&table.length<=rows[i]&&
      table.every(r=>Array.isArray(r)&&r.length===2&&hash(r[0])&&(r[1]===null||(i>0&&number(r[1]))))&&
      new Set(table.map(r=>r[0])).size===table.length,'table');
  }
  return data.layout;
}

// Missing pieces can be absent. Invalid records cannot be silently ignored,
// even with an otherwise complete second copy. Match within each file only.
export function repair(source,raw,pin,first,reserve){
  const layout=layoutFor(source,raw,pin);
  for(const slice of [first,reserve])need(Array.isArray(slice)&&slice.length===layout.length,'file list');
  const stats={expected:0,firstOnly:0,reserveOnly:0,both:0,missing:0,unmatched:0,rewrapped:0};
  const output=[],missing=[];
  for(const [i,order] of layout.entries()){
    const slots=new Map(order.map(([k,id])=>[k,{id,from:0}]));
    for(const [side,buf] of [first[i],reserve[i]].entries()){
      if(buf===null)continue;
      const seen=new Set();
      for(const {payload,key,id} of items(buf,i)){
        need(!seen.has(key),'duplicate on one source');
        seen.add(key);
        const slot=slots.get(key);
        if(!slot){stats.unmatched++;continue}
        const row=encode(slot.id===null?payload:{jsonrpc:'2.0',id:slot.id,result:payload});
        if(slot.from)need(row.equals(slot.row),'different responses at the same position');
        else{slot.row=row;if(id!==slot.id)stats.rewrapped++}
        slot.from|=1<<side;
      }
    }
    const pieces=[];
    let lost=0,total=0;
    for(const item of slots.values()){
      ++stats.expected;
      if(!item.from){++lost;++stats.missing;continue}
      ++stats[['','firstOnly','reserveOnly','both'][item.from]];
      total+=item.row.length;need(total<=size(i),'assembled file limit');
      pieces.push(item.row);
    }
    missing.push(lost);
    if(!lost)output.push(Buffer.concat(pieces));
  }
  const complete=stats.missing===0&&stats.unmatched===0;
  const report={scope:'ORDINARY_BYTES_ONLY',...stats,missingByFile:missing,complete,
    semanticReplay:false,selectedNameRequested:false,independentCustody:false,
    builderOutageProved:false,publicFinality:false,signingEnabled:false,release:false};
  if(!complete)return {report};
  match(output,source);
  need(index(source,output).equals(raw),'layout changed');
  return {report,parts:output};
}
