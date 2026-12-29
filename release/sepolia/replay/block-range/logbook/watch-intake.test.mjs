// Run in the same private network namespace as extend-intake.test.mjs.
// Pinned JS examples stand in for an outside reference. Test with Geth separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempDisposableSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {endpoint} from './custody-archive-fixture.mjs';
import {fixture} from './splice-fixture.mjs';
import {put,encode,anchor} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {watch} from './watch.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const example=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

async function drill(root,{earlier:a,later:b,tail}) {
  const write=(file,text)=>{
    const path=join(root,file);
    put(path,Buffer.isBuffer(text)?text:Buffer.from(text+'\n'));
    return path;
  };
  const given=[write('origin',a.settings.origin.slice(2)),write('programs',encode(a.settings.roles))];
  let prior=[];
  for(const step of [a,b]){
    const fresh=step===a;
    const pieces=fresh?a.held:tail;
    const n=step.settings.end;
    // No holder's receipts, slots, plaintext, search terms or request file.
    const raw=unpack([pieces[1],pieces[3]],n);
    assert.equal(raw.batches.size,0);
    assert.equal(raw.blocks.size,fresh?11:1);
    const expected=anchor(step.settings,step.held[1],step.held[3]).tip.slice(2);
    const folder=join(root,'obs-'+n);
    const fixed=[String(n),write('tip-'+n,expected),write('round-'+n,step.round),folder];
    await endpoint(raw,new Map(),async(port,stats)=>{
      const allowed=new Set(['eth_chainId','eth_getBlockByNumber','eth_getProof']);
      stats.observe=q=>{
        assert(allowed.has(q.method));
        if(q.method==='eth_getProof')assert.deepEqual(q.params[1],[]);
        if(!fresh&&q.method==='eth_getBlockByNumber')assert.equal(q.params[0],'0xc');
      };
      const call=()=>watch(['collect',...given,port,...fixed,...prior]);
      const result=await call();
      assert.equal(result.requestedFrom,fresh?1:12);
      assert.equal(result.referenceCompared,false);
      await assert.rejects(call());
      assert.equal(stats.count,fresh?18:8);
      assert.equal(stats.receipts+stats.storage+stats.refused,0);
    });
    // Stop the source before reopening, including the replacement.
    const held=[...fixed,write('ref-'+n,step.reference),write('separate-'+n,readFileSync(join(folder,'watch.pin')))];
    const check=()=>watch(['check',...given,...held,...prior]);
    const ok=await check();
    assert.equal(ok.blocks,n);
    assert.equal(ok.checkedProgramProofs,fresh?4:8);
    await assert.rejects(watch(['check',...given,...held.slice(0,5),join(folder,'watch.pin'),...prior]));
    // Repeat after independent single-file damage, restoring the exact old file.
    const data=fs=>[0,6].slice(0,fs.length/6).flatMap(i=>[...fs.slice(i+1,i+3),...fs.slice(i+4,i+6),
      ...['headers.ndjson','programs.ndjson','watch.pin'].map(k=>join(fs[i+3],k))]);
    for(const p of [...given,...data([...held,...prior])]){
      const old=readFileSync(p);
      try{
        writeFileSync(p,old.subarray(0,2));
        await assert.rejects(check());
      }finally{writeFileSync(p,old)}
    }
    assert.deepEqual(await check(),ok);
    prior=held;
  }
}
test('separate observer station reopens the two external points without either source',async()=>{
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(x=>x.internal),'isolate first');
  const temp=mkdtempDisposableSync(join(tmpdir(),'observer-'));
  try{await drill(temp.path,example)}finally{temp.remove()}
});
