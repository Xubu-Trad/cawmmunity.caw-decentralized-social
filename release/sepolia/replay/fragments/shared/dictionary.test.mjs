import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readRecord} from '../../block-range/parts/capture.mjs';
import {sample} from '../first.mjs';
import {openFragments,MissingPiece} from '../store.mjs';
import {heights,chunk,json,sha,readDictionary} from './dictionary.mjs';
import {openExamples,parts,subset} from './restore.mjs';

const inventory=readDictionary(),expected=readRecord(new URL('sample.json',import.meta.url));
const decimal=n=>'0x'+String(n).padStart(40,'0');

test('each assigned preimage is unique within a parent, with pinned shared bytes',()=>{
  assert.deepEqual(inventory.summary,expected.dictionary);
  for(const kind of ['nodes','code']){
    const [a,b]=inventory.inputs.map(s=>new Set(s[kind]));
    assert.deepEqual([a.size,b.size],expected.dictionary[kind].perBlock);
    const common=[...a].filter(x=>b.has(x));
    assert.equal(common.length,expected.dictionary[kind].shared);
    assert.equal(common.reduce((n,x)=>n+x.length/2-1,0),expected.dictionary[kind].sharedBytes);
  }
  assert.throws(()=>subset(inventory,12332194));
});

test('addresses 1 and 2 open under the intended roots and match both digest formats',()=>{
  const sent=[];
  const result=openExamples(inventory,(block,name,bytes)=>{
    const x=expected.paths.find(p=>p.block===block).result.find(p=>p.name===name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),x.fileSha256);
    const proof=JSON.parse(bytes);
    assert.equal(proof.address,x.address);
    assert.equal(proof.storageProof.length,0);
    sent.push([block,proof.address]);
  });
  assert.deepEqual(sent,heights.flatMap(n=>[[n,decimal(1)],[n,decimal(2)]]));
  assert.deepEqual(result,expected);
});

test('independently count the first two 8-node paths and check all single omissions',()=>{
  const paths=heights.map(n=>sample(n));
  const unique=[...new Set(paths.flatMap(x=>x.part.nodes))];
  assert.equal(unique.length,12);
  assert.equal(unique.reduce((v,n)=>v+n.length/2-1,0),5708);
  let failures=0,shared=0,saved=0;
  for(const lost of unique){
    const pool=openFragments([{nodes:unique.filter(n=>n!==lost),code:[]}]);
    let misses=0;
    for(const {target,part} of paths){
      const read=()=>pool.proofOnly(target.stateRoot,target.address);
      if(part.nodes.includes(lost)){
        assert.throws(read,e=>e instanceof MissingPiece&&e.kind==='node');
        misses++;
      } else assert.deepEqual(read().proof.accountProof,part.nodes);
    }
    failures+=misses;
    if(misses===2){shared++;saved+=lost.length/2-1}
  }
  assert.deepEqual([failures,shared,saved],[16,4,1452]);
});

for(const [i,height] of heights.entries()){
  test('the other subset cannot open the parent of '+height,()=>{
    const {target}=sample(height);
    const db=openFragments(parts(inventory.inputs[1-i]));
    assert.throws(()=>db.proofOnly(target.stateRoot,target.address),
      e=>e instanceof MissingPiece&&e.hash===target.stateRoot);
  });
}

function packed(raw){
  const bytes=gzipSync(raw);
  return [{kind:'nodes',name:'nodes-00.jsonl.gz',bytes:bytes.length,sha256:sha(bytes),
    decoded:raw.length,decodedSha256:sha(raw),count:1},0,bytes];
}

test('reject changed transport, decoded digest, name, count and inflated data',()=>{
  const [entry,i,bytes]=packed(json([1,'0x01']));
  assert.deepEqual(chunk(entry,i,bytes).values,[[1,'0x01']]);
  for(const change of [{name:'code-00.jsonl.gz'},{count:2},{count:0},{decoded:4},
    {decodedSha256:sha('')},{sha256:sha('')},{kind:'unexpected'}]){
    assert.throws(()=>chunk({...entry,...change},i,bytes));
  }
  assert.throws(()=>chunk(entry,i,bytes.subarray(1)));
  assert.throws(()=>chunk(entry,i+1,bytes));
  assert.throws(()=>chunk(...packed(Buffer.alloc(360001))));
});

for(const [name,row] of [
  ['no parent',[0,'0x01']],['extra parent',[4,'0x01']],['integer label as text',['1','0x01']],
  ['extra field',[1,'0x01','other']],['odd length',[3,'0x1']],['upper case',[2,'0xAB']],
  ['empty item',[2,'0x']],['too long',[3,'0x'+'aa'.repeat(1025)]]
])test('reject '+name+' even with recomputed file hashes',()=>assert.throws(()=>chunk(...packed(json(row)))));

test('noncanonical and invalid source rows fail',()=>{
  for(const b of [Buffer.from('[1, "0x01"]\n'),Buffer.from('[1,"0x01"]'),Buffer.from([255,10])]){
    assert.throws(()=>chunk(...packed(b)));
  }
});
