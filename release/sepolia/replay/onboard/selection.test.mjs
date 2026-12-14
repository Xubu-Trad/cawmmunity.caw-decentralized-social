// Reconstruct the RPC wire format of an existing signed Anvil transaction.
// No new signing and no claim that this local header was finalized.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {descriptor} from '../../browser/continuity/match.mjs';
import {select} from './account.mjs';
import {enroll} from './checkpoint.mjs';
import {restore} from './recover.mjs';

const {Transaction,toQuantity:q}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const data=process.env.CAW_RECOVERY_DATA;
const root=process.env.CAW_ONBOARD_ARCHIVES;
const load=name=>JSON.parse(readFileSync(join(data,name+'.json')));
function workspace(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-selection-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

function signed(raw){
  const tx=Transaction.from(raw);
  assert.ok([0,2].includes(tx.type));
  const {r,s,networkV,yParity}=tx.signature;
  return {type:q(tx.type),chainId:q(tx.chainId),to:tx.to,nonce:q(tx.nonce),
    value:q(tx.value),gas:q(tx.gasLimit),input:tx.data,r:q(r),s:q(s),
    v:q(tx.type===0?networkV:yParity),...(tx.type===0?{gasPrice:q(tx.gasPrice)}:{
      maxFeePerGas:q(tx.maxFeePerGas),maxPriorityFeePerGas:q(tx.maxPriorityFeePerGas),accessList:tx.accessList})};
}

test('locate transfer and second-position publication by original digest in signed bytes',{skip:!data},t=>{
  const dir=workspace(t);
  const {saved,outputs}=load('controls');
  for(const op of ['move','publish']){
    const {record,index,reads,distance}=load(op);
    const rows=name=>reads.filter(([request])=>JSON.parse(request)[0]===name).map(([,answer])=>answer);
    const block=rows('eth_getBlockByHash')[distance];
    const raw=rows('eth_getRawTransactionByHash');
    assert.equal(raw.length,block.transactions.length);
    const save=()=>writeFileSync(join(dir,'block.json'),JSON.stringify(block));
    block.transactions=raw.map(signed);
    save();
    const choose=digest=>select(dir,descriptor(record),digest);
    const selected=choose(saved[op]);
    assert.equal(selected.index,index);
    assert.equal(selected.raw,raw[index]);
    assert.equal(selected.hash,outputs[op]);
    assert.throws(()=>choose(saved.stake));
    block.transactions.push(block.transactions[index]);
    save();
    assert.throws(()=>choose(saved[op]));
  }
});

test('a local CAW intent cannot claim either unrelated public block even with a valid deployment fingerprint',
  {skip:!data || !root},async t=>{
    const dir=workspace(t);
    const receipt=join(dir,'pin'),deployment=join(dir,'descriptor');
    const file=fileURLToPath(new URL('link.json',import.meta.url));
    const beacon='0xf89c36985e444f5969e2866fdc10ca61834c8cdc2c3f4e1920154f984bc7a643';
    t.mock.method(Date,'now',()=>1000*(1655733600+11792544*12+900));
    const {receiptSha256:fingerprint}=await enroll(file,beacon,receipt,'node');
    const bytes=JSON.stringify(load('move').record);
    writeFileSync(deployment,bytes,{mode:0o600});
    const lookup={kind:'funded',digest:load('controls').saved.move,
      deploymentSha256:createHash('sha256').update(bytes).digest('hex')};
    for(const block of [12332195,12333044]){
      await assert.rejects(restore({file,receipt,fingerprint,block,lookup,deployment,
        archives:[join(root,String(block))]}),/No complete archive/);
    }
});
