// A content dictionary for two public Sepolia parents. Each chunk expands to
// UTF-8 JSON pairs, never a set of paths to extract or instructions to run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readBytes,readRecord} from '../../block-range/parts/capture.mjs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const heights=[12332195,12333044];
export const schema='caw/public-parent-dictionary/1';
export const types=['nodes','code'];
export const sha=v=>createHash('sha256').update(v).digest('hex');
export const json=v=>Buffer.from(JSON.stringify(v)+'\n');
export const save=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600,flag:'wx',flush:true});
export const folder=fileURLToPath(new URL('./material/',import.meta.url));
// Also bind the complete uncompressed rows. A substituted manifest with its
// own checksums is insufficient. The parent trie checks remain mandatory.
const streams={
  nodes:'a8677be9900cf71f0fe0294220a4c48975466ea2153188424a0e36a4f27e2b75',
  code:'f5b7939073b5ddd9f4ef5a6a9917224e5656818c72da42d63981d7639ba63101'
};
const limit=170000;
function valid(kind,pair){
  assert(types.includes(kind)&&Array.isArray(pair)&&pair.length===2);
  const [mask,value]=pair;
  assert([1,2,3].includes(mask)&&typeof value==='string');
  assert(value.length<=2+2*(kind==='nodes'?1024:65536)&&/^0x(?:[0-9a-f]{2})+$/.test(value));
}

// Each membership bit identifies one input. The retained values are checked
// again under the appropriate parent roots by the receiving planner.
export function createDictionary(inputs,out){
  assert(inputs.length===2);
  const chunks=[],summary={};
  mkdirSync(out,{mode:0o700});
  for(const kind of types){
    const index=new Map();
    for(const [i,records] of inputs.entries()){
      for(const x of records[kind])index.set(x,(index.get(x)??0)|(1<<i));
    }
    const sorted=[...index.keys()].sort();
    let block=[],size=0,rawBytes=0,sharedBytes=0;
    const all=createHash('sha256');
    function flush(){
      if(!block.length)return;
      const decoded=Buffer.concat(block),gz=gzipSync(decoded,{level:9});
      assert(decoded.length<=360000&&gz.length<=205000);
      const name=kind+'-'+String(chunks.length).padStart(2,'0')+'.jsonl.gz';
      chunks.push({name,kind,count:block.length,bytes:gz.length,sha256:sha(gz),
        decoded:decoded.length,decodedSha256:sha(decoded)});
      save(join(out,name),gz);
      all.update(decoded);
      block=[];size=0;
    }
    for(const x of sorted){
      const mask=index.get(x),pair=[mask,x];
      valid(kind,pair);
      const bytes=x.length/2-1;
      if(size+bytes>limit||block.length>=1024)flush();
      size+=bytes;
      rawBytes+=bytes;
      if(mask===3)sharedBytes+=bytes;
      block.push(json(pair));
    }
    flush();
    summary[kind]={perBlock:inputs.map(v=>v[kind].size),shared:[...index.values()].filter(m=>m===3).length,
      records:index.size,rawBytes,sharedBytes,decodedSha256:all.digest('hex')};
  }
  const m={schema,heights,summary,chunks};
  save(join(out,'manifest.json'),json(m));
  return m;
}

export function chunk(entry,i,packed){
  const {kind}=entry;
  assert(types.includes(kind)&&entry.name===kind+'-'+String(i).padStart(2,'0')+'.jsonl.gz');
  assert(packed.length===entry.bytes&&packed.length<=205000&&sha(packed)===entry.sha256);
  const raw=gunzipSync(packed,{maxOutputLength:360000});
  assert(raw.length===entry.decoded&&sha(raw)===entry.decodedSha256);
  const text=new TextDecoder('utf8',{fatal:true}).decode(raw);
  assert(text.endsWith('\n')&&entry.count>=1&&entry.count<=1024);
  const lines=text.slice(0,-1).split('\n');
  assert(lines.length===entry.count);
  const values=lines.map(line=>{
    const pair=JSON.parse(line);
    valid(kind,pair);
    assert.equal(line,JSON.stringify(pair));
    return pair;
  });
  return {raw,values};
}

export function readDictionary(dir=folder){
  const m=readRecord(join(dir,'manifest.json'),64000);
  assert.equal(m.schema,schema);
  assert.deepEqual(m.heights,heights);
  assert(Array.isArray(m.chunks)&&m.chunks.length>0&&m.chunks.length<=48);
  assert.deepEqual(Object.keys(m.summary).sort(),['code','nodes']);
  const inputs=heights.map(()=>({nodes:[],code:[]}));
  for(const kind of types){
    const hash=createHash('sha256');
    let last='',records=0,shared=0,sharedBytes=0,rawBytes=0;
    for(const [i,entry] of m.chunks.entries()){
      assert(types.includes(entry.kind));
      if(entry.kind!==kind)continue;
      const name=kind+'-'+String(i).padStart(2,'0')+'.jsonl.gz';
      assert.equal(entry.name,name);
      const {raw,values}=chunk(entry,i,readBytes(join(dir,name),205000));
      hash.update(raw);
      for(const [mask,v] of values){
        assert(v>last,'order or duplicate');
        last=v;records++;rawBytes+=v.length/2-1;
        if(mask===3){shared++;sharedBytes+=v.length/2-1}
        if(mask&1)inputs[0][kind].push(v);
        if(mask&2)inputs[1][kind].push(v);
      }
    }
    assert(records>0&&rawBytes<=4*1024*1024);
    assert.equal(m.summary[kind].decodedSha256,streams[kind]);
    assert.deepEqual({perBlock:inputs.map(v=>v[kind].length),shared,records,rawBytes,sharedBytes,
      decodedSha256:hash.digest('hex')},m.summary[kind]);
  }
  return {inputs,summary:m.summary};
}
