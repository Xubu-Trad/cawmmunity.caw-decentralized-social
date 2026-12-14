// Exercise the real disposable transfer. No recorded outputs are used as inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,queries,readEels} from './reads.mjs';
import {fixture} from './local.mjs';

const engine={source:process.env.CAW_EELS_SOURCE,python:process.env.CAW_EELS_PYTHON};
const other='0x'+'ff'.repeat(32);
const reject=fn=>assert.throws(fn,/Incomplete account comparison/);

test('two readers agree on the local transfer and reject changed evidence',async t=>{
  assert.ok(process.env.CAW_RECOVERY_DATA && engine.source && engine.python);
  const result=await fixture('move',engine,async ({rows,anchors,reply,world,work})=>{
    const index=method=>rows.findIndex(row=>row.request[0]===method);
    const proof=index('eth_getProof'),getter=index('eth_call'),code=index('eth_getCode');
    assert.ok(Math.min(proof,getter,code)>=0);
    const changes=[
      ['side swapped',x=>x.anchors.reverse()],
      ['block hash changed',x=>x.anchors[0][0]=other],
      ['state root changed',x=>x.anchors[1][1]=other],
      ['last read omitted',x=>x.values.pop()],
      ['extra result',x=>x.values.push(x.values[0])],
      ['out of order',x=>x.values.reverse()],
      ['wrong code',x=>x.values[code]=other],
      ['getter changed',x=>x.values[getter]=other],
      ['code hash',x=>x.values[proof].codeHash=other],
      ['storage root',x=>x.values[proof].storageHash=other],
      ['wrong address',x=>x.values[proof].address=other.slice(0,42)],
      ['account nonce',x=>x.values[proof].nonce='0x200'],
      ['account balance',x=>x.values[proof].balance='0x123456'],
      ['slot changed',x=>x.values[proof].storageProof[0].key=other],
      ['slot value',x=>x.values[proof].storageProof[0].value='0x9876543210'],
      ['extra field',x=>x.trusted=true],
      ['local report with public verdict',x=>x.verdict='00'.repeat(43)]
    ];
    for(const [label,edit] of changes)await t.test(label,()=>{
      const altered=structuredClone(reply);
      edit(altered);
      reject(()=>compare(rows,anchors,altered));
    });
    for(const [label,edit] of [
      ['height instead of hash',x=>x[0].request[1].pop()],
      ['uncanonical query',x=>x[0].request[1].at(-1).requireCanonical=false],
      ['unsolicited block',x=>x[0].request[1].at(-1).blockHash=other],
      ['duplicate slot',x=>x[proof].request[1][1].push(x[proof].request[1][1][0])],
      ['different operation',x=>x[getter].request[0]='eth_estimateGas'],
      ['inconsistent trie key',x=>x[proof].response.storageProof[0].key=other],
      ['missing account proof',x=>x[proof].response.accountProof=[]],
      ['noncanonical balance',x=>x[proof].response.balance='0x01']
    ])await t.test(label,()=>{
      const input=structuredClone(rows);
      edit(input);
      reject(()=>compare(input,anchors,reply));
    });
    await t.test('public path never admits fixture-only code reads or calls',()=>{
      reject(()=>queries(rows,anchors));
      reject(()=>compare(rows,anchors,reply,{}));
    });
    await t.test('pre-state alone cannot imply a recovered post-state',()=>{
      reject(()=>queries(rows.filter(row=>row.request[1].at(-1).blockHash===anchors[0][0]),anchors,true));
    });
    for(const field of ['state','codes'])await t.test('missing '+field+' stops EELS',()=>{
      assert.throws(()=>readEels({...engine,work,rows,anchors,local:{...world,[field]:[]}}),
        err=>err.status===1 && !!err.stderr?.length);
    });
  });
  assert.equal(result.op,'move');
  assert.equal(result.index,0);
  assert.equal(result.counts.matched,29);
});
