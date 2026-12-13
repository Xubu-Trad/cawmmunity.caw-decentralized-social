import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {verifySepoliaHeader} from './headers.mjs';
import {keccak256Hex} from '../../../reference/keccak256.mjs';
import {inspectExecutionHeader} from '../../../reference/ethereum-execution-header.mjs';

// Header-only snapshot, eth_getBlockByNumber("finalized",false), PublicNode.
// The fixed test clock is the block timestamp, never a live freshness claim.
const header = Object.freeze(JSON.parse(readFileSync(new URL('./sample-header.json',import.meta.url))));
const now = 1797170004;
const hash = '0xa6f0858bfc25baf65d7c7b891053954960d0eb7fc1030fe10f677bb6d7db3572';
const check = (block,options={}) => verifySepoliaHeader(block,{now,...options});
const reject = (block,code,options) =>
  assert.throws(()=>check(block,options),{code:'SEPOLIA_HEADER_'+code});

test('reconstructs the public Amsterdam header without a provider, side effects or body claims',()=>{
  const result = check(header,{number:'0xbc21e8',hash});
  assert.deepEqual(check(header,{number:12329448}),result);
  assert.equal(result.profile,'amsterdam-23');
  assert.equal(result.timestamp,now);
  assert.equal(result.hash,hash);
  assert.equal(keccak256Hex(result.rlp),hash);
  assert.equal(result.headerHashVerified,true);
  assert.ok(Object.isFrozen(result));
  for (const flag of ['consensusVerified','executionVerified','finalityVerified','bodyCommitmentsVerified'])
    assert.equal(result[flag],false);
  const response = {size:'0x10',uncles:[],transactions:[],withdrawals:[],...header};
  assert.deepEqual(check(response),result);
});

test('synthetic fork boundaries agree with ethers 6.16.0 vectors and older reference layouts',()=>{
  // Independently computed with ethers.keccak256(ethers.encodeRlp(fields)).
  // Deliberately synthetic block numbers and bodies.
  const q = n=>'0x'+n.toString(16);
  for (const [timestamp,profile,expected] of [
    [1706655072,'cancun-20','0xb4173e620c381a2f1878a4cf31d4cdc4f7f77ea3b7b730901d92074b38499f02'],
    [1741159764,'cancun-20','0x5455ab01713bf90e1489df9352db345f757e4342e24636810f08dff6b5a1a61e'],
    [1741159776,'prague-21','0x5c5fb4743eec58c01c85704ffcc41190695f61130bd7f3182e3fe04c97d6ce27'],
    [1791294804,'prague-21','0xc08eebe4a7eaa59a83651e28862e841bbfa7a597f1114e1cf92bf71251e6d9c9'],
    [1791294816,'amsterdam-23','0xf31eb7c8fe18b492ed1d7423a56a86c441a9e3307340b880d07be6bbf2e227eb']
  ]) {
    const block = {...header,timestamp:q(timestamp),number:'0x1',extraData:'0x',
      blobGasUsed:'0x0',excessBlobGas:'0x0',slotNumber:q((timestamp-1655733600)/12),hash:expected};
    if (timestamp<1791294816) {
      delete block.blockAccessListHash;
      delete block.slotNumber;
    }
    if (timestamp<1741159776) delete block.requestsHash;
    const result = check(block,{now:timestamp});
    assert.equal(result.profile,profile);
    assert.equal(keccak256Hex(result.rlp),expected);
    if (profile!=='amsterdam-23') {
      const selection = {schema:'caw-execution-header-selection/1',profile,hash:expected};
      assert.equal(inspectExecutionHeader(block,selection).rlp,result.rlp);
      reject({...block,blockAccessListHash:header.hash},'LAYOUT',{now:timestamp});
    }
  }
});

test('hash binds each commitment and requires exact selection of height and hash',()=>{
  for (const field of ['parentHash','miner','stateRoot','transactionsRoot','receiptsRoot','logsBloom',
    'extraData','mixHash','withdrawalsRoot','parentBeaconBlockRoot','blockAccessListHash','requestsHash','hash']) {
    const hex = header[field];
    reject({...header,[field]:hex.slice(0,-1)+(hex.endsWith('1')?'2':'1')},'HASH_MISMATCH');
  }
  reject({...header,number:'0x2'},'HASH_MISMATCH');
  reject(header,'SELECTED_NUMBER',{number:12329449});
  reject(header,'SELECTED_HASH',{hash:header.parentHash});
  reject(header,'QUANTITY',{number:'0x0bc21e8'});
});

test('rejects malformed and ambiguous execution fields before hashing',()=>{
  for (const field of ['slotNumber','blockAccessListHash','requestsHash','nonce','blobGasUsed']) {
    const block = {...header};
    delete block[field];
    reject(block,'LAYOUT');
  }
  for (const value of [null,'0X1','0x','0x00','0xA','0x1\n',1,'0x1'+'0'.repeat(16)])
    reject({...header,number:value},'QUANTITY');
  reject({...header,number:'0x20000000000000'},'NUMBER');
  reject({...header,baseFeePerGas:'0x1'+'0'.repeat(64)},'QUANTITY');
  for (const value of [null,'0x1','0x'+'11'.repeat(33),'0xFF','0xpp'])
    reject({...header,extraData:value},'DATA');
  reject({...header,logsBloom:'0x00'},'DATA');
  reject({...header,nonce:'0x0000000000000001'},'MERGE');
  reject({...header,gasUsed:'0xffffffff'},'GAS');
  reject({...header,slotNumber:'0x0'},'SLOT');
  reject({...header,timestamp:'0x6b1ea355'},'SLOT');
  reject({...header,timestamp:'0x1'},'TIMESTAMP');
  reject({...header,unknownField:'0x00'},'SCHEMA');
  let touched=false;
  reject({...header,get miner(){ touched=true; }},'SCHEMA');
  assert.equal(touched,false);
});

test('explicit Unix-second windows are inclusive, bounded by the caller and independent of machine time',()=>{
  assert.equal(check(header,{now:now+3600}).ageSeconds,3600);
  assert.equal(check(header,{now:now-30}).ageSeconds,-30);
  reject(header,'AGE',{now:now+3601});
  reject(header,'AGE',{now:now-31});
  reject(header,'AGE',{now:now+1,maxAgeSeconds:0});
  reject(header,'AGE',{now:now-1,maxFutureSeconds:0});
  for (const value of [undefined,1.1,NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1])
    reject(header,'CLOCK',{now:value});
});
