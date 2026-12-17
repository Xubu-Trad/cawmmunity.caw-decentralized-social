import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reader,collect,inventory,Missing} from './acquire.mjs';
import {recover,selected} from './recover.mjs';
import {savedState} from './public/check.mjs';
import {rlp} from '../state/trie.mjs';
import {inspectRows,inspectAmsterdam,receiptsRoot,publicReceiptsRoot} from './receipts.mjs';

const read=n=>readFileSync(new URL('example/'+n,import.meta.url),'utf8');
const load=k=>read(k+'.ndjson').trim().split('\n').map(x=>JSON.parse(x));
const blocks=load('blocks'),receipts=load('receipts'),paths=load('proofs');
const pins={...JSON.parse(read('pins.json')),roles:paths.map(x=>[x.address,x.codeHash]),points:[11,12]};
function archive(substitute=(_,__,x)=>x){
  const calls=[];
  async function read(method,p){
    calls.push([method,p]);
    let value;
    switch(method){
      case 'eth_chainId':value='0xaa36a7';break;
      case 'eth_getBlockByNumber':assert.equal(p[1],false);value=blocks[Number(p[0])-1];break;
      case 'eth_getBlockReceipts':value=receipts[Number(p[0])-1];break;
      case 'eth_getProof':
        assert.deepEqual(p.slice(1),[[],'0xc']);
        value=paths.find(x=>x.address===p[0]);break;
      default:throw Error('unexpected');
    }
    return substitute(method,p,structuredClone(value));
  }
  read.calls=calls;
  return read;
}

test('standby supplies exactly three valid replacements and selection happens locally',async()=>{
  const normal=archive(),complete=await collect([normal],pins);
  const first=archive((method,p,value)=>{
    if(method==='eth_getBlockByNumber'&&p[0]==='0x4')value.timestamp='0x1';
    if(method==='eth_getBlockReceipts'&&p[0]==='0x8')throw Error('no receipts');
    if(method==='eth_getProof'&&p[0]===paths[3].address)value.accountProof.pop();
    return value;
  });
  const standby=archive();
  const out=await collect([first,standby],pins);
  assert.deepEqual(out.files,complete.files);
  assert.deepEqual(standby.calls.map(c=>c[0]),['eth_chainId','eth_getBlockReceipts','eth_getBlockByNumber','eth_getProof']);
  assert(!/mist|fern/.test(JSON.stringify([first.calls,standby.calls,out.report])));
  assert.equal(first.calls.filter(x=>x[0]==='eth_getBlockReceipts').length,11);
  const [a,b]=out.report.metrics;
  assert.equal(a.header.invalid,1);assert.equal(a.account.invalid,1);assert.equal(a.receipts.unavailable,1);
  assert.equal(b.header.used+b.receipts.used+b.account.used,3);
  assert.equal(out.report.independentCustody,false);
  const h=recover(out.files,pins);
  assert.notEqual(selected(h,11,'mist').account.owner,selected(h,12,'mist').account.owner);
  assert.notEqual(selected(h,12,'mist').account.owner,selected(h,12,'fern').account.owner);
  assert.equal(out.report.posts,2);
});

test('pin, missing data, wrong chain and wrong candidate checks stop before publication',async()=>{
  const bad=archive((m,p,v)=>m==='eth_chainId'?'0x1':v);
  await assert.rejects(()=>collect([bad],pins),/no verified chain/);
  assert.equal(bad.calls.length,1);
  const fresh=archive();
  await assert.rejects(()=>collect([fresh],{...pins,roles:pins.roles.slice().reverse()}));
  assert.equal(fresh.calls.length,0);
  const badReceipt=archive((m,p,v)=>{
    if(m==='eth_getBlockReceipts'&&p[0]==='0x9')v[0].logs=[];
    return v;
  });
  await assert.rejects(()=>collect([bad,badReceipt],pins),e=>e instanceof Missing&&e.part==='receipts'&&e.index===9);
  await assert.rejects(()=>collect([archive()],{...pins,tip:'0x'+'aa'.repeat(32)}),/no verified header 12/);
  await assert.rejects(()=>inventory([fresh,fresh]));
  await assert.rejects(()=>inventory([]));
});

test('trial collector cannot send full bodies, arbitrary calls, storage requests or names',async()=>{
  for(const dest of ['https://example.test','http://localhost:1234','http://127.0.0.1:5000/?x',
    'http://127.0.0.1:80','http://127.0.0.1:003','http://127.0.0.1:654321']){
    assert.throws(()=>reader(dest));
  }
  const read=reader('http://127.0.0.1:18888');
  for(const [m,p] of [['eth_getBlockByNumber',['0x1',true]],['eth_getBlockReceipts',['latest']],
    ['eth_getProof',[paths[0].address,['0x1'],'0x1']],['eth_getRawTransactionByHash',[pins.tip]],
    ['eth_call',[]],['eth_chainId',['mist']]]){
    await assert.rejects(()=>read(m,p),/only ordinary public reads/);
  }
});

test('changing a type or a cumulative gas amount cannot select the other profile',()=>{
  const h=JSON.parse(read('after.json'))[1][0];
  const batch=structuredClone(receipts[11]);
  batch[0].type='0x4';
  assert.throws(()=>inspectRows(h,pins.tip,12,batch),/transaction profile/);
  batch[0].type=receipts[11][0].type;batch[0].cumulativeGasUsed='0x100000';
  assert.throws(()=>inspectRows(h,pins.tip,12,batch),/cumulative gas/);
  assert.throws(()=>inspectAmsterdam(blocks[11],batch,{height:12,hash:pins.tip,
    stateRoot:blocks[11].stateRoot,timestamp:1900000012}));
});

test('RLP receipt index widths agree with independently constructed Python tries',()=>{
  const roots=JSON.parse(readFileSync(new URL('./public/roots.json',import.meta.url)));
  assert.deepEqual(Object.keys(roots),['127','128','129','255','256','257','258','273','512']);
  const rows=Array.from({length:512},(_,i)=>{
    let n=(21000*(i+1)).toString(16);
    const gas=Buffer.from((n.length%2?'0':'')+n,'hex');
    return rlp([Buffer.of(1),gas,Buffer.alloc(256),[]]);
  });
  for(const [n,root] of Object.entries(roots)){
    const values=rows.slice(0,Number(n));
    assert.equal(publicReceiptsRoot(values),root);
    if(Number(n)<=128)assert.equal(receiptsRoot(values),root);
    else assert.throws(()=>receiptsRoot(values),/receipt count/);
  }
  assert.throws(()=>publicReceiptsRoot([...rows,rows[0]]));
});

test('retained system paths are bound to one historical state and do not supply a profile',()=>{
  const r=savedState();
  assert.equal(r.previouslyRetainedSystemProofs,4);
  assert.equal(r.previouslyRetainedStorageChecks,6);
  assert.equal(r.profileProofsUsed,0);
  assert.equal(r.freshSystemProofsClaimed,false);
});
