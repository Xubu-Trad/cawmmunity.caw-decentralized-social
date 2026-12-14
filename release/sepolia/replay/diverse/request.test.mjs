import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {requestRoot} from './request.mjs';

// Minimal structurally valid SSZ. No claim of execution validity.
function empty(){
  const bytes=Buffer.alloc(634);
  bytes.writeUInt16BE(0x1501);
  bytes.writeBigUInt64LE(11155111n,10);
  const table=(base,positions,values)=>positions.forEach((p,i)=>bytes.writeUInt32LE(values[i],base+p));
  table(2,[0,4],[16,620]);
  table(18,[0,4,40],[44,584,584]);
  table(62,[436,504,508,528],[540,540,540,540]);
  table(602,[0,4,8,12,16],[20,20,20,20,20]);
  table(622,[0,4,8],[12,12,12]);
  return bytes;
}

test('strict Sepolia framing and nested container offsets',()=>{
  const bytes=empty();
  assert.match(requestRoot(bytes),/^0x[0-9a-f]{64}$/);
  assert.throws(()=>requestRoot(bytes.subarray(0,bytes.length-1)));
  for(const offset of [0,2,6,10,18,22,58,62+436,62+504,62+508,62+528,602,606,610,614,618,622,626,630]){
    const bad=Buffer.from(bytes);
    bad[offset]^=1;
    assert.throws(()=>requestRoot(bad),/Invalid Sepolia stateless input/);
  }
});

// Expected NewPayloadRequest roots taken from the first 32 bytes of each
// eth-act fixture's statelessOutputBytes, independently of the client run.
const publicInputs=process.env.CAW_ONBOARD_INPUTS;
const controls=[
  [12332195,'0x5a8e4afb5e0f212fbbb69e30b7befb20ee5213848cddb3dad0363061f953e79f'],
  [12333044,'0xfce11d927f03e9c4471920cf61829a3c784f4431685bf5d10d936bc8b9c9226f']
];

for(const [block,expected] of controls){
  test('request commitment matches public Amsterdam input '+block,
    {skip:!publicInputs && 'provide CAW_ONBOARD_INPUTS with the historical controls'},()=>{
      const input=readFileSync(join(publicInputs,'stateless',block+'.ssz'));
      assert.equal(requestRoot(input),expected);
      const payload=18+44;
      const txList=payload+input.readUInt32LE(payload+504);
      const witness=2+input.readUInt32LE(6);
      const state=witness+input.readUInt32LE(witness);
      for(const position of [txList,state]){
        const bad=Buffer.from(input);
        bad.writeUInt32LE(3,position);
        assert.throws(()=>requestRoot(bad),/Invalid Sepolia stateless input/);
      }
      const changed=Buffer.from(input);
      changed[txList+input.readUInt32LE(txList)]^=1;
      assert.notEqual(requestRoot(changed),expected);
      // A different witness preimage still targets the same request.
      // Witness validation must be performed separately by execution.
      input[state+input.readUInt32LE(state)]^=1;
      assert.equal(requestRoot(input),expected);
    });
}
