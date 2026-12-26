// Line-delimited UTF-8 with a separate outside digest for each complete file.
// Never increase the shared single-object decoder's limits.
import assert from 'node:assert/strict';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {width,bytes,fingerprint} from './parent-line.mjs';

export const maxBytes=2*1024*1024;
export function encodeWalk(c){
  const raw=Buffer.concat([c.meta,...c.blocks].map(bytes));
  assert(raw.length<=maxBytes,'oversized walk');
  return raw;
}
export function readWalk(raw,pin){
  assert(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=maxBytes&&
    fingerprint(raw)===pin&&raw.at(-1)===10,'execution file changed');
  const rows=[];
  let start=0;
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  for(let i=0;i<raw.length;++i){
    if(raw[i]!==10)continue;
    assert(i>start&&i-start<=4096&&rows.length<width+2,'execution line budget');
    rows.push(parseBoundedJson(decoder.decode(raw.subarray(start,i)),4096));
    start=i+1;
  }
  assert(rows.length>=4,'short execution file');
  const [meta,...blocks]=rows,record={meta,blocks};
  assert(encodeWalk(record).equals(raw),'unexpected file encoding');
  return record;
}
