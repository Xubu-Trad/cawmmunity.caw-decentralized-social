// Structural tests of the receipt join. No signature fixture here.
// The complete drill runs the pinned Go helper on real retained packets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rawData} from './custody-archive-fixture.mjs';
import {link} from './associated-reader.mjs';
import {record} from './body-capture.mjs';
import {context,reopen} from './range-pair.mjs';
import {encode} from './range-reader.mjs';
import {ordinary} from '../state/pieces.mjs';
import {hash,rlp,data} from '../state/trie.mjs';
import {receiptsRoot} from './receipts.mjs';

const source=rawData('example');
const digest=n=>n.toString(16).padStart(64,'0');
function vector(){
  const blocks=[],receipts=[],opened=[];
  let prev='0x'+digest(1),seq=0;
  for(let n=1;n<=12;n++){
    const b=structuredClone(source.parts.blocks.get(n)[0]);
    const h=ordinary(b),rows=structuredClone(source.parts.batches.get(n)?.[0]??[]);
    const packets=rows.map(item=>{
      const type=Number(item.type);
      // Deliberately unsigned tiny strings stand in for the helper output
      // here. Only the post-decode join is being exercised.
      const raw=Buffer.from([type||0xc1,++seq]);
      return {Hash:hash(raw),Raw:'0x'+raw.toString('hex'),Payer:'0x'+'aa'.repeat(20),Type:type,
        Target:'',Nonce:String(seq-1),Gas:'99999999',FeeCap:'9000000000000',
        Tip:type===2?'10':'9000000000000',Value:'0'};
    });
    b.transactions=packets.map(p=>p.Hash);
    h[0]=b.parentHash=prev;
    h[4]=b.transactionsRoot=receiptsRoot(packets.map(p=>data(p.Raw)));
    prev=b.hash=hash(rlp(h.map(x=>data(x))));
    for(const item of rows){
      item.blockHash=prev;
      for(const log of item.logs)if('blockHash' in log)log.blockHash=prev;
    }
    blocks.push(b);
    if(rows.length)receipts.push(rows);
    opened.push({Number:n,Block:b.hash,Parent:b.parentHash,Root:h[4],ReceiptRoot:h[5],Packets:packets});
  }
  const run=()=>link([null,Buffer.concat(blocks.map(encode)),Buffer.concat(receipts.map(encode))],12,opened);
  return {blocks,receipts,opened,run};
}

test('the fee belongs to the signed packet at exactly this receipt index',()=>{
  const {run,blocks,receipts}=vector();
  const rows=run();
  assert.equal(rows.length,17);
  for(const p of rows){
    const h=blocks[p.height-1],r=receipts.find(rs=>Number(rs[0].blockNumber)===p.height);
    const consumed=BigInt(r[p.index].cumulativeGasUsed)-BigInt(r[p.index-1]?.cumulativeGasUsed??0);
    assert.equal(p.gasUsed,String(consumed));
    const price=p.type===2?BigInt(h.baseFeePerGas)+10n:9000000000000n;
    assert.equal(p.networkChargeWei,String(price*consumed));
    assert.equal(p.hash,h.transactions[p.index]);
    assert.equal(p.networkPayer,'0x'+'aa'.repeat(20));
    assert.equal(p.ok,r[p.index].status==='0x1');
  }
  assert(rows.some(p=>p.index>0));
});

test('an incorrect packet or a missing nonempty receipt group refuses the whole join',()=>{
  for(const damage of [
    v=>v.opened.splice(2,1),
    v=>v.opened[0].Packets[0].Type=4,
    v=>v.opened[0].Packets[0].Raw='0x',
    v=>v.opened[0].Packets[0].FeeCap='-1',
    v=>v.opened[1].Packets[0].Nonce='99',
    v=>v.opened[0].Packets[0].Payer='anonymous',
    v=>v.opened.find(x=>x.Packets.length>1).Packets.reverse(),
    v=>v.blocks[0].transactions.push('0x'+digest(10)),
    v=>v.opened[1].Block=v.opened[2].Block,
    v=>v.receipts.pop(),
    v=>v.receipts.push(v.receipts[0]),
    v=>v.receipts[0][0].status='0x0'
  ]){
    const v=vector();damage(v);assert.throws(v.run);
  }
});

test('gas, sender and hash labels never override the receipt position',()=>{
  for(const [key,value] of Object.entries({from:'0x'+'ab'.repeat(20),gasUsed:'0x0',
    effectiveGasPrice:'0x0',transactionHash:'0x'+digest(2),to:'0x'+'11'.repeat(20)})){
    const {receipts,run}=vector();receipts[0][0][key]=value;assert.throws(run,/label/);
  }
});

test('a substituted transaction and matching display hash still need the ordered trie',()=>{
  const {opened,blocks,run}=vector();
  const p=opened[0].Packets[0];p.Raw+='00';
  p.Hash=blocks[0].transactions[0]=hash(data(p.Raw));
  assert.throws(run,/ordered signed/);
});

test('no negotiation down to an unlinked or same-boot comparison',()=>{
  const modes=['practice','reopened','linked-practice','linked-reopened'];
  const plans=modes.map(s=>context(s,'a'.repeat(40),12,digest(1),digest(2)));
  assert.equal(new Set(plans).size,4);
  const args=[plans[3],'a',digest(3),digest(4),digest(5)];
  assert.throws(()=>reopen(...args,digest(5),modes[3]));
  assert.equal(reopen(...args,digest(6),modes[3]).type,'ready');
  assert.throws(()=>context('linked','a'.repeat(40),12,digest(1),digest(2)));
});

test('the block recorder accepts no spelling, remote URL, missing range or extra argument',async()=>{
  for(const args of [['start','5','/x','/y','3000','user'],['start','5','/x','/y','https://example.invalid'],
    ['start','4097','/x','/y','3000'],['start','5','/x','/y','65536']])
    await assert.rejects(record(args));
});
