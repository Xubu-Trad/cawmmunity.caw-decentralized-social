import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {checkStorage} from './storage.mjs';
import {bindingOf,recover,selected,unpack} from './recover.mjs';
import {rehearse} from './repair.mjs';
import {receiptsRoot,inspectRows} from './receipts.mjs';
import {Ledger} from './ledger.mjs';
import {Distribution} from './rewards.mjs';
import {data,hash,rlp} from '../state/trie.mjs';

const file=name=>fileURLToPath(new URL('./example/'+name,import.meta.url));
const read=name=>readFileSync(file(name));
const pins={...JSON.parse(read('pins.json')),points:[5,7,8,9,10,11,12]};
const names=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];
const sources=names.map(read);
const cases=sources.map(bytes=>bytes.toString().trim().split('\n').map(x=>JSON.parse(x)));
const encode=v=>Buffer.from(v.map(x=>JSON.stringify(x)).join('\n')+'\n');
const exercise=(edit,override={})=>{
  const items=structuredClone(cases);
  edit(...items);
  return recover(items.map(encode),{...pins,...override});
};
const baseline=recover(sources,pins);
const address='0x'+'dd'.repeat(20);
const id='0x'+'02'.repeat(32);
const amount=x=>String(BigInt(x)*10n**18n);

test('recover both names from all ordinary results, then open a separate state commitment at both heights',()=>{
  assert.equal(baseline.receipts,17);
  const a=selected(baseline,11,'mist'),b=selected(baseline,12,'mist');
  assert.equal(b.account.Credit,amount(51900));
  assert.equal(b.account.Stake,amount(100));
  assert.equal(b.account.Direct,amount(1600));
  assert.equal(b.account.Rewards,amount(5400));
  assert.equal(b.account.Pending,amount(5400));
  assert.equal(b.account.Epoch,'2');
  assert.notEqual(a.account.owner,b.account.owner);
  assert.deepEqual({...b.account,Epoch:'1',owner:a.account.owner},a.account);
  assert.equal(b.account.posts[0].Writer,a.account.owner);
  assert.equal(b.account.posts[0].Block,8);
  assert.equal(b.account.posts[0].Body,'A light in the valley. 灯');
  assert.equal(b.transfers.length,2);
  assert.equal(b.transfers[1].Block,12);
  assert.equal(b.failedThroughPoint,1);
  assert.equal(b.signingAuthorityRecovered||b.walletNonceRecovered||b.transactionAssociation||
    b.accountStorageCompared||b.transactionReplay||b.publicFinality||b.independentCustody||b.initialTrustEstablished,false);
  const other=selected(baseline,12,'fern');
  assert.equal(other.account.posts[0].Body,'دریچه‌ای رو به باغ');
  assert.equal(other.account.Credit,amount(47800));
  assert.equal(other.account.Rewards,amount(5000));
  assert.equal(other.pool.escrow,amount(100000));
  assert.equal(other.pool.totalCredit,amount(99700));
  assert.equal(other.pool.totalStaked,amount(300));
  assert.deepEqual(selected(baseline,9,'mist').account,selected(baseline,10,'mist').account);
  for(const [point,frame] of [[11,'before.json'],[12,'after.json']]){
    const r=checkStorage(baseline,point,read(frame));
    assert(r.supplyChecked&&r.liabilitiesChecked&&r.accountStorageCompared);
    assert.equal(r.names,2);assert.equal(r.posts,2);
  }
});

test('reverse and split inventories, omit one item at a time and repair only from valid candidates',()=>{
  const report=rehearse(sources,pins,7,12);
  assert.equal(report.refusals,6);
  assert.equal(report.repairs,2);
  assert.equal(report.matchedViews,7);
  assert.deepEqual(exercise((h,r,p)=>{h.reverse();r.reverse();p.reverse()}),baseline);
  // Empty batches have no identity and can be omitted for a committed empty block.
  assert.deepEqual(exercise((h,r)=>r.splice(10,1)),baseline);
});

test('identity and storage must match the independently supplied pins',()=>{
  for(const override of [{tip:id},{binding:'2'.repeat(64)},{end:13},{points:[10,10]},{points:[12,11]},{points:[4]}])
    assert.throws(()=>exercise(()=>{},override));
  assert.throws(()=>exercise(h=>{h[0].hash=id}),/missing valid block 1/);
  assert.throws(()=>exercise(h=>{h[1].requestsHash=id}));
  assert.throws(()=>exercise(h=>{h[2].transactions=[{}]}));
  assert.throws(()=>exercise((h,r,p)=>{p[0]=p[1]}));
  assert.throws(()=>exercise((h,r,p)=>{p[2].codeHash=id}));
  assert.throws(()=>exercise((h,r,p)=>{p[0].balance='0x1'}));
  assert.throws(()=>selected(baseline,12,'stranger'));
  assert.throws(()=>selected(baseline,12,'Mist'));
  assert.throws(()=>selected(baseline,6,'mist'));
  const [, , ,accounts]=JSON.parse(read('after.json'));
  const binding=bindingOf(accounts.map(x=>x.slice(0,2)).reverse());
  assert.throws(()=>exercise(()=>{},{binding}));
  for(const mutate of [
    f=>{f[3][2][2].pop()},f=>{f[4][0][2]+='!'},f=>{f[4].reverse()},f=>{f[3].reverse()},
    f=>{f[1][0][3]=id},f=>{f[2].pop()}
  ]){
    let f=JSON.parse(read('after.json'));mutate(f);
    assert.throws(()=>checkStorage(baseline,12,Buffer.from(JSON.stringify(f)+'\n')));
  }
  assert.throws(()=>checkStorage(baseline,11,read('after.json')));
  const changed=structuredClone(baseline);
  changed.views.get(12).records.values().next().value.Credit='0';
  assert.throws(()=>checkStorage(changed,12,read('after.json')),/earnings/);
});

test('roots, receipt positions, revert status, bloom, event positions and type bytes are checked',()=>{
  for(const mutate of [
    x=>{x[0].transactionIndex='0x1'},x=>{x[0].type='0x7e'},x=>{x[0].status='0x0'},
    x=>{x[0].cumulativeGasUsed='0x0'},x=>{x[0].logs[0].topics[1]=id},
    x=>{x[1].logs[1].data+='00'},x=>{x[1].logs[1].removed=true},
    x=>{x[1].logs[1].logIndex='0x0'},x=>{x[1].logsBloom='0x'+'00'.repeat(256)},
    x=>{x[0].blockHash=id},x=>{x.reverse()},x=>{x.pop()}
  ])assert.throws(()=>exercise((_,r)=>mutate(r[7])),/missing valid receipts 8/);
  assert.throws(()=>exercise((_,r)=>{r[9][0].status='0x1'}));
  assert.throws(()=>exercise((_,r)=>{r[1]=[]}));
  assert.throws(()=>inspectRows(baseline.headers[6],id,7,cases[1][6]));
  assert.throws(()=>receiptsRoot(Array(129).fill(Buffer.of(1))));
  const one=Buffer.from('abc'),v=rlp([Buffer.from([0x20,0x80]),one]);
  assert.equal(receiptsRoot([one]),hash(v));
  assert.equal(data(id).length,32);
  assert.deepEqual(exercise((h,r)=>{
    h[6].transactions=[id];
    Object.assign(r[7][1],{from:address,to:address,transactionHash:id,effectiveGasPrice:'0x123'});
  }),baseline);
});

test('malformed envelopes and excess alternatives produce no partial result',()=>{
  for(const bad of [Buffer.from([255]),Buffer.from('[]\nnull'),Buffer.from('{"error":{}}'),
    Buffer.from('{"jsonrpc":"2.0","result":[],"error":{}}'),Buffer.from('{"result":[],"result":[]}'),
    Buffer.alloc(0),Buffer.alloc(8388609)]){
    assert.throws(()=>unpack([bad],12));
  }
  assert.throws(()=>unpack(Array(65).fill(Buffer.from('[]')),12));
  assert.throws(()=>unpack(Array(5).fill(sources[0]),12),/alternatives/);
});

test('invalid business events cannot create a fabricated account view even if receipt roots are not being tested',()=>{
  function processTo(end,edit=()=>{}){
    const book=new Ledger(baseline.roles);
    for(let i=0;i<end;i++)for(const [j,row] of inspectRows(baseline.headers[i],cases[0][i].hash,i+1,cases[1][i]).entries()){
      if(i===end-1)edit(row,j);
      book.apply(i+1,row);
    }
    return book.snapshot();
  }
  assert.equal(processTo(12).records.size,2);
  assert.throws(()=>processTo(6,r=>r.logs.shift()));
  assert.throws(()=>processTo(8,r=>{r.logs[0].topics[3]=id}));
  assert.throws(()=>processTo(8,r=>{r.logs[0].data=r.logs[0].data.slice(0,-2)+'01'}));
  assert.throws(()=>processTo(8,r=>{r.logs[1].data='0x'+'00'.repeat(64)}));
  assert.throws(()=>processTo(9,r=>{r.logs[0].topics[1]=id}));
  assert.throws(()=>processTo(12,r=>{r.logs[0].topics[1]='0x'+'00'.repeat(32)}));
  assert.throws(()=>processTo(12,r=>{r.logs[0].address=address}));
});

test('pending rewards survive transfer, same-owner exclusion, non-power-of-two growth and swap removal',()=>{
  const u=new Distribution();
  const items=Array.from({length:42},(_,i)=>({owner:i%7,stake:0n,liquid:0n,realized:0n}));
  const total=()=>items.reduce((s,a)=>s+a.realized+u.pending(a),0n);
  let allocated=0n;
  for(const [i,item] of items.entries()){
    u.stake(item,BigInt(i+1));
    if(i===0)continue;
    const before=items.map(a=>a.realized+u.pending(a));
    const eligible=items.filter(a=>a.owner!==item.owner).reduce((s,a)=>s+a.stake,0n);
    u.reward(item,73n,eligible);allocated+=73n;
    assert.equal(total(),allocated);
    items.forEach((a,j)=>{if(a.owner===item.owner)assert.equal(a.realized+u.pending(a),before[j])});
  }
  const accrued=items[3].realized+u.pending(items[3]);
  items[3].owner=10;
  assert.equal(items[3].realized+u.pending(items[3]),accrued);
  for(const i of [0,3,41,20,2,17,26]){
    u.unstake(items[i],items[i].stake);assert.equal(total(),allocated);
  }
  u.stake(items[2],37n);u.unstake(items[2],3n);
  for(const a of items)if(a.stake)u.settle(a.index);
  assert.equal(total(),allocated);
  assert.equal(u.total,items.reduce((s,a)=>s+a.stake,0n));
  assert.throws(()=>u.reward(items[1],1n,0n));
});

test('CLI selects a name on stdin after local verification and emits no account on failure',()=>{
  const call=(text,tip=pins.tip)=>spawnSync(process.execPath,[fileURLToPath(new URL('./recover.mjs',import.meta.url)),
    '12','12',tip,pins.binding,...names.map(file)],{input:text,encoding:'utf8'});
  const r=call('mist\n');
  assert.equal(r.status,0);assert.equal(r.stderr,'');
  assert.deepEqual(JSON.parse(r.stdout),selected(baseline,12,'mist'));
  for(const v of [call('mist',id),call('confidentialword'),call('mist\nfern\n')]){
    assert.equal(v.status,2);assert.equal(v.stdout,'');assert(!/mist|fern|confidentialword/.test(v.stderr));
  }
});

test('single-command public report checks both sides and emits no identities',async()=>{
  const {main,transfer}=await import('./verify.mjs');
  const report=main(['example']);
  assert.equal(report.scope,'INVENTED_RECEIPT_EXAMPLE');
  assert.equal(report.receipts,17);
  assert.equal(report.compared.length,2);
  assert.equal(report.loss.refusals,6);
  assert.equal(report.independentCustody,false);
  assert(!/0x|mist|fern|light in the valley/.test(JSON.stringify(report)));
  assert.throws(()=>main([]));
  assert.throws(()=>transfer(baseline,9,10));
  assert.throws(()=>transfer(baseline,10,12));
  const bad=structuredClone(baseline);
  const v=bad.views.get(12),k=v.transfers.at(-1).ID;
  v.records.get(k).Credit='1';
  assert.throws(()=>transfer(bad,11,12));
});
