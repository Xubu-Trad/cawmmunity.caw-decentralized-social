import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {link,match,reference} from './checkpoint.mjs';

const targets=[
  "0xbea61d7e41b3fc876663517c22d71995389db0330414dc287633c28c8dd882bb",
  "0x28c589e44c957cf7e6ef95b7b110c978fd5e863786efc77422e1855b215c193d",
  "0x44d577de1e735bca9c979a8f89c2bcc7f51971acad6e83ea87e42f702e0a2f92",
  "0x13fa71601e1124af3b8fc4e8765422273a45710a3894ed6e916f11742a2f8aaa"
];

test('bind every target, refuse a repeated, omitted, changed or unproved word',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'caw-branch-check-'));
  try{
    const proof=()=>JSON.parse(readFileSync(reference));
    const data=await link(join(folder,'original.json'),proof());
    assert.deepEqual(Object.values(data.blocks),targets);
    let i=0;
    for(const edit of [
      p=>p.pop(),
      p=>p[3]=p[2],
      p=>p[1].value=p[4].value,
      p=>p[4].proof.pop(),
      p=>p[0].proof.length=0
    ]){
      const altered=proof();
      edit(altered.storageProof);
      await assert.rejects(link(join(folder,'bad-'+ ++i+'.json'),altered));
    }
  }finally{rmSync(folder,{recursive:true,force:true})}
});

test('require all four actual blocks in order, not a matching subset or an unrelated receipt',()=>{
  const checks=targets.map((hash,i)=>({block:12339356+i,hash,parent:targets[i-1],
    carried:i>0,anchors:['s'+i,'s'+(i+1)]}));
  const branch=Object.fromEntries(checks.map(c=>[c.block,c.hash]));
  match(branch,checks);
  for(const change of [
    c=>c.reverse(),c=>c.pop(),c=>c[1].hash=c[3].hash,c=>c[2].carried=false,
    c=>c[2].parent=c[0].hash,c=>c[1].anchors[0]='unrelated'
  ]){
    const changed=structuredClone(checks);
    change(changed);
    assert.throws(()=>match(branch,changed));
  }
});
