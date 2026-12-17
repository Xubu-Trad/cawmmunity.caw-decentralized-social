import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readState} from './read.mjs';
import {input} from './state.mjs';
import {recover,split} from './pieces.mjs';

const bytes=file=>input(fileURLToPath(new URL('example/'+file+'.json',import.meta.url)));
const before=bytes('before'),after=bytes('after');
const pins={...JSON.parse(bytes('pins')),point:7};
const a=split(before),b=split(after);
const older=a.headers.subarray(0,a.headers.length-b.headers.length);
const change=(file,fn)=>{
  const v=JSON.parse(file);fn(v);return Buffer.from(JSON.stringify(v)+'\n');
};
const damaged=change(b.posts,row=>row[2][2]='uncommitted');
test('older state, newer post copy and out-of-order headers',()=>{
  const joined=recover([b.headers,b.posts,a.state,older],pins);
  assert.deepEqual(joined,before);
  for(const name of ['mist','fern']){
    assert.deepEqual(readState(joined,{...pins,name}),readState(before,{...pins,name}));
  }
});
test('a later copy cannot replace earlier storage',()=>{
  assert.throws(()=>recover([a.headers,b.state,a.posts],pins),/missing storage at 7/);
});
test('a bad publication is not an empty feed',()=>{
  assert.throws(()=>recover([a.headers,a.state,damaged],pins),/missing publication 1/);
});
test('repair both missing pieces without changing pins',()=>{
  const raw=recover([a.headers,b.state,damaged,b.posts,a.state],pins);
  assert.deepEqual(raw,before);
});
test('larger header inventory and earlier valid post can restore later state',()=>{
  assert.deepEqual(recover([a.headers,b.state,a.posts],{...pins,point:8}),after);
});
test('cannot use the wrong point or outside hash',()=>{
  assert.throws(()=>recover([b.headers,a.state,a.posts],pins),/missing header 7/);
  assert.throws(()=>recover([older,a.state,a.posts],pins),/missing header 8/);
  assert.throws(()=>recover([a.headers,a.posts,a.state],{...pins,tip:'0x'+'00'.repeat(32)}),/missing header 8/);
});
test('refuse unknown record, failed RPC and signed transaction fields',()=>{
  const misuse=[['new',0],{jsonrpc:'2.0',error:{code:1}},{uncles:[],withdrawals:[],transactions:[{}]}];
  for(const row of misuse)assert.throws(()=>recover([Buffer.from(JSON.stringify(row))],pins));
});
test('copies and line budgets are bounded',()=>{
  assert.throws(()=>recover(Array(5).fill(a.state),pins),/storage copies/);
  assert.throws(()=>recover(Array(9).fill(b.posts),pins),/body copies/);
  assert.throws(()=>recover([Buffer.alloc(16385,10)],pins),/record count/);
});
test('ordinary hash-only block records recover in RPC order or reverse',()=>{
  const names='parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot'.split(' ');
  const list=JSON.parse(before)[1];
  const row=(h,i)=>{
    const record={hash:i===1?pins.tip:list[1][0],withdrawals:[],uncles:[],transactions:[]};
    names.forEach((k,j)=>record[k]=[7,8,9,10,11,15,17,18].includes(j)?
      '0x'+BigInt(h[j]==='0x'?'0x0':h[j]).toString(16):h[j]);
    return record;
  };
  const [left,right]=list.map(row);
  const records=()=>Buffer.from(JSON.stringify({jsonrpc:'2.0',id:55,result:right})+'\r\n'+JSON.stringify(left));
  assert.deepEqual(recover([records(),a.state,b.posts],pins),before);
  left.gasLimit='0x00';
  assert.throws(()=>recover([records(),a.state,b.posts],pins),/quantity/);
  left.gasLimit='0x1';
  assert.throws(()=>recover([records(),a.state,b.posts],pins),/block hash/);
});
