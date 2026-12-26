// Test input shaper. Reconstruct ordinary full-block RPC fields from
// retained, already mined public envelopes. No RPC, mnemonic or signing.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {bindingOf,allTrialViews} from '../logbook/recover.mjs';
const {Transaction,toQuantity:q,version}=createRequire(import.meta.url)('ethers');
assert.equal(version,'6.16.0');
const lines=v=>v.map(x=>JSON.stringify(x)+'\n').join('');
const json=p=>JSON.parse(readFileSync(p));
const [s,first,second,root]=process.argv.slice(2);
function emit(path,name,buf){writeFileSync(join(path,name),buf,{flag:'wx',mode:0o600})}
const nonce=()=>randomBytes(32).toString('hex');
for(const [i,file] of [first,second].entries()){
  const key=i?'second':'first';
  const dir=join(root,key);
  mkdirSync(dir,{mode:0o700});
  const [body,events,notes]=['body','events','notes'].map(k=>join(dir,k));
  for(const o of [body,events,notes])mkdirSync(o,{mode:0o700});
  const folder=join(s,key),packet=json(file);
  const tip=json(fileURLToPath(new URL('results/'+key+'.json',import.meta.url))).terminalHash;
  assert.equal(packet.schema,'community.caw/local/block-range/1');
  assert.equal(packet.blocks.length,170);assert.equal(packet.blocks.at(-1).header.hash,tip);
  const files=['blocks','receipts','proofs'].map(k=>{
    const buf=readFileSync(join(folder,k+'.ndjson'));
    emit(events,k+'.ndjson',buf);
    return buf;
  });
  const rows=b=>b.toString().trim().split('\n').map(s=>{const r=JSON.parse(s);return r.result??r});
  const blocks=rows(files[0]).sort((a,b)=>Number(a.number)-Number(b.number));
  const proofs=rows(files[2]);
  assert.equal(proofs.length,4);
  assert.equal(blocks.length,170);
  const roles=proofs.map(x=>[x.address,x.codeHash]);
  const binding=bindingOf(roles);
  const history=allTrialViews(files,{end:170,tip,binding});
  assert.deepEqual(Array.from(history.views.values(),v=>v.records.size).slice(0,5),[0,0,1,1,1]);
  const full=packet.blocks.map(({header,entries},n)=>{
    const block=blocks[n];
    assert.equal(header.hash,block.hash);
    const transactions=entries.map(({txid,raw},k)=>{
      const t=Transaction.from(raw);
      assert.equal(t.hash,txid);
      assert.equal(t.serialized,raw);
      assert.equal(t.hash,block.transactions[k]);
      return {type:q(t.type),chainId:q(t.chainId),nonce:q(t.nonce),from:t.from,to:t.to,
        value:q(t.value),gas:q(t.gasLimit),input:t.data,accessList:t.accessList,hash:t.hash,
        maxPriorityFeePerGas:q(t.maxPriorityFeePerGas),maxFeePerGas:q(t.maxFeePerGas),
        blockHash:header.hash,blockNumber:header.number,transactionIndex:q(k),
        yParity:q(t.signature.yParity),r:q(t.signature.r),s:q(t.signature.s)};
    });
    assert.equal(transactions.length,block.transactions.length);
    return {...block,transactions};
  });
  emit(body,'blocks.ndjson',lines(full));
  emit(body,'proofs.ndjson',lines(proofs.slice().reverse()));
  emit(notes,'roles.json',JSON.stringify(roles));
  const round=nonce();
  const reference=createHash('sha256').update(JSON.stringify(['caw/pre-cutoff-reference/1','trial',round,170,tip,binding])).digest('hex');
  emit(notes,'pins.json',JSON.stringify({round,reference,tip,binding}));
}
