// These tests guard the scope of the invented example only. A reader of real
// chain data must never generate or accept these labels as transaction proof.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {data,hash,word} from '../state/trie.mjs';
import {recover,selected} from './recover.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const pins=JSON.parse(file('pins.json'));
const blocks=file('blocks.ndjson');
const lines=b=>b.toString().trim().split('\n').map(x=>JSON.parse(x));
const mock=(label,index)=>hash(Buffer.concat([label,word(BigInt(index))]));

test('all 17 identifiers and all 11 populated transaction roots are placeholders, including block 12',()=>{
  assert.equal(pins.scope,'INVENTED_RECEIPT_EXAMPLE');
  let identifiers=0,roots=0;
  const rows=lines(blocks);
  assert.equal(rows.length,12);
  for(const [i,block] of rows.entries()){
    const number=i+1;
    assert.equal(Number(block.number),number);
    if(number<=10)assert.equal(block.stateRoot,mock(Buffer.from('unmodeled'),number));
    if(number===11){
      assert.equal(block.transactionsRoot,hash(Buffer.from([0x80])));
      assert.deepEqual(block.transactions,[]);
      continue;
    }
    const label=mock(Buffer.from('no transaction proof'),number);
    assert.equal(block.transactionsRoot,label);
    roots++;
    assert.ok(block.transactions.length>0);
    for(const [j,id] of block.transactions.entries()){
      assert.equal(id,mock(data(label,32),j));
      identifiers++;
    }
  }
  assert.equal(roots,11);
  assert.equal(identifiers,17);
});

test('credit already includes pending amounts in exact integer base units on both sides of the handoff',()=>{
  const hist=recover([blocks,file('receipts.ndjson'),file('proofs.ndjson')],{...pins,points:[11,12]});
  const unit=10n**18n;
  for(const point of [11,12]){
    const {account}=selected(hist,point,'mist');
    assert.equal(account.Credit,'51900000000000000000000');
    assert.equal(BigInt(account.Pending),5400n*unit);
    assert.equal(BigInt(account.Credit)-BigInt(account.Pending),46500n*unit);
    assert.equal(BigInt(account.Stake),100n*unit);
    assert.equal(account.posts[0].Block,8);
  }
});
