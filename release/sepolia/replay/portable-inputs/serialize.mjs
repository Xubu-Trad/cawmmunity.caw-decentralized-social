// A bounded encoder for the two historical Amsterdam examples (empty execution requests).
// Build the payload and proof bytes from independently checked fields in this acquisition.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {requestRoot} from '../diverse/request.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {addresses} from './prestate.mjs';

const {decodeRlp,keccak256}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const pins=new Map([
  [12332195,'0x5a8e4afb5e0f212fbbb69e30b7befb20ee5213848cddb3dad0363061f953e79f'],
  [12333044,'0xfce11d927f03e9c4471920cf61829a3c784f4431685bf5d10d936bc8b9c9226f']
]);
const requests=['deposits','withdrawals','consolidations','builder_deposits','builder_exits'];

function bytes(text,size){
  assert.ok(typeof text==='string' && /^0x([0-9a-fA-F]{2})*$/.test(text));
  const buf=Buffer.from(text.slice(2),'hex');
  if(size!==undefined)assert.equal(buf.length,size);
  return buf;
}
function le(value,width=8) {
  const n=BigInt(value);
  assert.ok(n>=0n && n<(1n<<BigInt(width*8)),'field overflow');
  return Buffer.from(n.toString(16).padStart(width*2,'0'),'hex').reverse();
}

// Fixed buffers occupy their field. Arrays contain the bytes for one variable field.
function container(...fields){
  let offset=fields.reduce((n,x)=>n+(Array.isArray(x)?4:x.length),0);
  const fixed=[],variable=[];
  for(const field of fields){
    if(!Array.isArray(field)){
      assert.ok(Buffer.isBuffer(field));
      fixed.push(field);
    }else{
      assert.equal(field.length,1);
      fixed.push(le(offset,4));
      variable.push(field[0]);
      offset+=field[0].length;
    }
  }
  assert.ok(offset<=16*1048576,'control size');
  return Buffer.concat([...fixed,...variable],offset);
}
function list(items){
  assert.ok(items.length<65536);
  return container(...items.map(x=>[bytes(x)]));
}

export function serialize({body,witness,header:h},response){
  const {payload:p,parent_beacon_block_root:beacon,execution_requests:actions}=response.data.message;
  const n=Number(h.number);
  assert.ok(pins.has(n));
  assert.equal(beacon,h.parentBeaconBlockRoot);
  assert.equal(h.requestsHash,'0x'+digest(Buffer.alloc(0)));
  assert.deepEqual(Object.keys(actions).sort(),[...requests].sort());
  for(const k of requests)assert.ok(Array.isArray(actions[k]) && actions[k].length===0);
  for(const [value,claimed] of [[p.block_hash,h.hash],[p.parent_hash,h.parentHash],
    [p.fee_recipient,h.miner],[p.prev_randao,h.mixHash],[p.state_root,h.stateRoot],
    [p.receipts_root,h.receiptsRoot],[p.logs_bloom,h.logsBloom],[p.extra_data,h.extraData]])
    assert.equal(value.toLowerCase(),claimed.toLowerCase());
  for(const [value,claimed] of [[p.gas_limit,h.gasLimit],[p.gas_used,h.gasUsed],
    [p.blob_gas_used,h.blobGasUsed],[p.excess_blob_gas,h.excessBlobGas],
    [p.timestamp,h.timestamp],[p.block_number,h.number],[p.base_fee_per_gas,h.baseFeePerGas],
    [p.slot_number,h.slotNumber]]){
    assert.ok(typeof value==='string' && /^(0|[1-9][0-9]{0,77})$/.test(value));
    assert.equal(BigInt(value),BigInt(claimed));
  }
  addresses(p.block_access_list,h.blockAccessListHash);
  const versions=[];
  for(const tx of body.transactions){
    if(tx.startsWith('0x03')){
      const fields=decodeRlp('0x'+tx.slice(4));
      assert.ok(fields.length===14 && Array.isArray(fields[10]) && fields[10].length>0);
      for(const v of fields[10]){
        const b=bytes(v,32);
        assert.equal(b[0],1);
        versions.push(b);
      }
    }
  }
  assert.equal(versions.length*131072,Number(h.blobGasUsed));
  const withdrawals=Buffer.concat(body.withdrawals.flatMap(w=>[
    le(w.index),le(w.validatorIndex),bytes(w.address,20),le(w.amount)]));
  const payload=container(bytes(h.parentHash,32),bytes(h.miner,20),bytes(h.stateRoot,32),
    bytes(h.receiptsRoot,32),bytes(h.logsBloom,256),bytes(h.mixHash,32),
    le(h.number),le(h.gasLimit),le(h.gasUsed),le(h.timestamp),[bytes(h.extraData)],
    le(h.baseFeePerGas,32),bytes(h.hash,32),[list(body.transactions)],[withdrawals],
    le(h.blobGasUsed),le(h.excessBlobGas),[bytes(p.block_access_list)],le(h.slotNumber));
  const emptyActions=container(...requests.map(()=>[Buffer.alloc(0)]));
  const request=container([payload],[Buffer.concat(versions)],bytes(beacon,32),[emptyActions]);
  assert.equal(witness.headers.length,1);
  assert.equal(keccak256(witness.headers[0]),h.parentHash);
  const proof=container([list(witness.state)],[list(witness.codes)],[list(witness.headers)]);
  const input=Buffer.concat([Buffer.from([0x15,0x01]),container([request],[proof],le(11155111))]);
  const decoded=unpack(input,h);
  assert.deepEqual(decoded.body,body);
  assert.deepEqual(decoded.witness,witness);
  const root=requestRoot(input);
  assert.equal(root,pins.get(n));
  return {input,requestRoot:root,sha256:digest(input),versionedHashes:versions.length};
}
