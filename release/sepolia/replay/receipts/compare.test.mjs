import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {compare,fromEels,fromGeth} from './compare.mjs';
import {verify} from './recover.mjs';
import {execute,sha} from '../diverse/engines.mjs';
import {requestRoot} from '../diverse/request.mjs';

const {decodeRlp,encodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const {CAW_ONBOARD_INPUTS:data,CAW_EXTERNAL_ARCHIVES:archives,CAW_ETHREX:binary,
  CAW_ETHREX_SHA256:binarySha256,CAW_EELS_SOURCE:source,CAW_EELS_PYTHON:python}=process.env;
const required={skip:!(data && archives && binary && binarySha256 && python && source)};
const temp=t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-receipts-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  return dir;
};
const bad='0x'+'ff'.repeat(32);
const previous=JSON.parse(readFileSync(new URL('../diverse/verified.json',import.meta.url))).blocks;

test('no fallback to payload-only recovery or ambiguous funded selection',async()=>{
  const t={block:12332195};
  for(const targets of [[],[t,t],[t]])
    await assert.rejects(verify({targets,engine:{binary,binarySha256}}),/Incomplete execution/);
  await assert.rejects(verify({targets:[t,{block:12333044}],account:{}}),/Incomplete execution/);
});

test('a valid request hash alone cannot produce a receipt transcript',required,t=>{
  const dir=temp(t);
  for(const {block} of previous){
    const raw=readFileSync(join(data,'stateless',block+'.ssz'));
    const at=2+raw.readUInt32LE(6);
    const bytes=Buffer.concat([raw.subarray(0,at),Buffer.alloc(12)]);
    for(let i=0;i<12;i+=4)bytes.writeUInt32LE(12,at+i);
    assert.equal(requestRoot(bytes),requestRoot(raw));
    assert.throws(()=>fromEels(bytes,{python,source},dir),e=>e.status===1 && e.stdout.length===0);
    assert.throws(()=>fromGeth(join(archives,String(block)),bad));
  }
});

for(const prev of previous)test('full receipt comparison and altered evidence at '+prev.block,required,t=>{
  const file=join(data,'stateless',String(prev.block));
  const raw=readFileSync(file+'.ssz'),header=JSON.parse(readFileSync(file+'.json')).execution;
  assert.equal(sha(raw),prev.inputSha256);
  const rust=execute(raw,{binary,binarySha256});
  const geth=fromGeth(join(archives,String(prev.block)),header.hash);
  const eels=fromEels(raw,{python,source},temp(t));
  const result=compare(raw,header,geth,eels,rust);
  const expected=prev.block===12332195?[105,4,285]:[117,3,343];
  assert.deepEqual([result.matched,result.reverted,result.logs],expected);
  assert.equal(result.matched,prev.transactions);
  assert.equal(result.successful,prev.successful);
  assert.equal(result.blockGas,BigInt(header.gasUsed).toString());
  assert.notEqual(result.blockGas,result.cumulativeGas);
  // The two engine outputs are separate inputs. Make the same change
  // on both while keeping the original claimed roots and block labels.
  const index=geth.receipts.findIndex(({receipt},i)=>i>0 && i<geth.receipts.length-1 &&
    receipt.startsWith('0x02') && decodeRlp('0x'+receipt.slice(4))[3].length>0);
  assert.ok(index>0);
  for(const mutate of [
    f=>f[0]=f[0]==='0x'?'0x01':'0x',
    f=>{const v=BigInt(f[1])+1n,s=v.toString(16);f[1]='0x'+s.padStart(s.length+s.length%2,'0');},
    f=>f[2]='0x'+'ff'.repeat(256),f=>f[3][0][0]='0x'+'ff'.repeat(20),
    f=>{const t=f[3][0][1];t[0]=t[0]===bad?'0x'+'00'.repeat(32):bad;},
    f=>f[3][0][2]+='ff',f=>f[3].pop()
  ]){
    const a=structuredClone(geth),b=structuredClone(eels);
    const fields=decodeRlp('0x'+a.receipts[index].receipt.slice(4));
    mutate(fields);
    a.receipts[index].receipt=b.receipts[index].receipt='0x02'+encodeRlp(fields).slice(2);
    assert.throws(()=>compare(raw,header,a,b,rust),/ordered receipt root/);
  }
  assert.throws(()=>compare(raw,{...header,transactionsRoot:bad},geth,eels,rust),/ordered transaction root/);
  const reject=mutate=>{
    const copy=structuredClone(eels);
    mutate(copy);
    assert.throws(()=>compare(raw,header,geth,copy,rust));
  };
  for(const mutate of [
    x=>x.hash=bad,x=>x.block++,x=>x.receiptsRoot=bad,x=>x.validationResult='00'.repeat(43),
    x=>x.receipts.pop(),x=>x.receipts.reverse(),x=>x.receipts[0]=x.receipts[1],
    x=>x.receipts[0].transactionHash=bad,x=>x.receipts.at(-1).receipt+='00',
    x=>x.cumulativeGas=x.executionGas=x.stateGas='0'
  ])reject(mutate);
  // Keep both claimed roots and transaction labels unchanged. Alter only one
  // field in an otherwise well-formed typed receipt containing a log.
  for(const change of [
    f=>f[0]='0x',f=>f[1]='0x01',f=>f[2]='0x'+'ff'.repeat(256),
    f=>f[3][0][0]='0x'+'ff'.repeat(20),f=>f[3][0][1].push(bad),
    f=>f[3][0][2]+='ff',f=>f[3].pop()
  ])reject(x=>{
    const row=x.receipts.find(r=>r.receipt.startsWith('0x02') &&
      decodeRlp('0x'+r.receipt.slice(4))[3].length>0);
    const fields=decodeRlp('0x'+row.receipt.slice(4));
    change(fields);
    row.receipt='0x02'+encodeRlp(fields).slice(2);
  });
});
