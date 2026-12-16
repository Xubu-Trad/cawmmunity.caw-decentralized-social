import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {anchor} from '../onboard/history.mjs';
import {receiptAt,bindRows,replay} from './local.mjs';

const {encodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const block=77;
const data=(n,ok,gas,t='')=>({
  transactionHash:'0x'+String(n).repeat(64),
  receipt:'0x'+t+encodeRlp([ok?'0x01':'0x',gas,'0x'+'00'.repeat(256),[]]).slice(2)
});
const rows=[data(2,true,'0x61a8'),data(1,false,'0xdbba','02')];
const requests=rows.map(({transactionHash:transaction},i)=>({request:i,block,index:i,transaction}));
const matches=requests.map((row,i)=>({...row,logs:0,status:i?'REVERTED':'SUCCESS',gasUsed:i?31250:25000}));
const inputs={receipts:rows};

test('selected legacy and typed charges are cumulative differences',()=>{
  bindRows(requests,matches,block,inputs,inputs);
  assert.equal(receiptAt(rows,1).gasUsed,31250);
  assert.equal(receiptAt(rows,1).status,'REVERTED');
  for(const index of [-1,0.5,2])assert.throws(()=>receiptAt(rows,index));
  for(const item of [data(3,false,'0x61a8','01'),data(3,false,'0x31','01'),data(3,true,'0x7530','05')]){
    assert.throws(()=>receiptAt([rows[0],item],1));
  }
});

test('selection needs identical local results, unique positions and matching locators',()=>{
  for(const patch of [{gasUsed:56250},{logs:1},{request:0},{status:'SUCCESS'},
    {transaction:rows[0].transactionHash},{block:15},{index:0}]){
    const bad=[matches[0],{...matches[1],...patch}];
    assert.throws(()=>bindRows(requests,bad,block,inputs,inputs));
  }
  for(const item of [data(1,true,'0xdbba','02'),data(3,false,'0xdbba','02'),data(1,false,'0xdbbb','02')]){
    const other={receipts:[rows[0],item]};
    assert.throws(()=>bindRows(requests,matches,block,inputs,other));
    assert.throws(()=>bindRows(requests,matches,block,other,inputs));
  }
  assert.throws(()=>bindRows(requests,matches.slice(0,1),block,inputs,inputs));
});

test('an incomplete history or a different selector cannot yield execution credit',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-history-test-'));
  try{
    const history=mkdtempSync(join(dir,'periods-')),source=mkdtempSync(join(dir,'files-'));
    for(const root of ['0x'+'11'.repeat(32),anchor]){
      const result=await replay(root,history,source);
      assert.equal(result.result,'INCOMPLETE');
      assert.equal(result.blocks.length,0);
      for(const key of ['executionVerified','signingEnabled','publicActivation','initialTrustEstablished',
        'currentCheckpointUsable','operatorIndependenceEstablished','fundedAccountVerified'])
        assert.equal(result[key],false);
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
});
