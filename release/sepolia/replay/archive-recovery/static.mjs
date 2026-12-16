// Recover both header pairs and the exact execution inputs from the two
// public Amsterdam archive members alone. The JSON views are synthesized,
// never attributed to an RPC, beacon API or signer. No receipt data is read.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {orderedEnvelopeRoot} from '../../../../reference/ethereum-block-transactions.mjs';
import {fixtures} from '../independent/fixtures.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {serialize} from '../portable-inputs/serialize.mjs';
import {checked,identify,json,limits,sha} from './references.mjs';
import {directory,persist} from './rebuild.mjs';
import {separate} from './records.mjs';

const {decodeRlp,encodeRlp,keccak256,toBeHex}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const bytes=x=>Buffer.from(x.slice(2),'hex');
const addressHex=buf=>'0x'+buf.toString('hex');
const decimal=x=>BigInt(x).toString();
const quantity=x=>'0x'+BigInt(x).toString(16);
const minimal=x=>BigInt(x)===0n?'0x':toBeHex(x);
const fields=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty '+
  'number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot blobGasUsed '+
  'excessBlobGas parentBeaconBlockRoot requestsHash blockAccessListHash slotNumber').split(' ');
const numeric=new Set([7,8,9,10,11,15,17,18,22]);

export function parentFields(raw,parentHash,height){
  assert.equal(keccak256(raw),parentHash);
  const items=decodeRlp(raw);
  assert.equal(items.length,fields.length);
  const out={hash:parentHash};
  for(const [i,name] of fields.entries()){
    const field=items[i];
    assert.equal(typeof field,'string');
    out[name]=numeric.has(i)?quantity(field==='0x'?0:field):field;
  }
  assert.equal(checked(out,parentHash,height-1).rlp,raw);
  return out;
}

export function staticBlock(input,n){
  const pin=fixtures[n];
  assert.ok(pin && Buffer.isBuffer(input) && input.length>=602 && input.length<=16*1048576);
  assert.equal(input.readUInt16BE(),0x1501);
  assert.equal(input.readBigUInt64LE(10),11155111n);
  assert.equal(input.readUInt32LE(2),16);
  const request=input.subarray(18,2+input.readUInt32LE(6));
  assert.equal(request.readUInt32LE(0),44);
  const p=request.subarray(44,request.readUInt32LE(4));
  assert.ok(p.length>=540 && p.readUInt32LE(436)===540);
  const hex=(start,end)=>addressHex(p.subarray(start,end));
  const u64=i=>quantity(p.readBigUInt64LE(i));
  const header={hash:hex(472,504),parentHash:hex(0,32),miner:hex(32,52),stateRoot:hex(52,84),
    receiptsRoot:hex(84,116),logsBloom:hex(116,372),mixHash:hex(372,404),number:u64(404),
    gasLimit:u64(412),gasUsed:u64(420),timestamp:u64(428),extraData:hex(540,p.readUInt32LE(504)),
    baseFeePerGas:quantity(addressHex(Buffer.from(p.subarray(440,472)).reverse())),blobGasUsed:u64(512),
    excessBlobGas:u64(520),slotNumber:u64(532),parentBeaconBlockRoot:addressHex(request.subarray(8,40)),
    sha3Uncles:keccak256('0xc0'),nonce:'0x0000000000000000',difficulty:'0x0',uncles:[]};
  assert.equal(header.hash,pin.hash);
  assert.equal(header.number,quantity(n));
  const {body,witness}=unpack(input,header);
  assert.equal(witness.headers.length,1);
  const parent=parentFields(witness.headers[0],header.parentHash,n);
  const access=hex(p.readUInt32LE(528),p.length);
  const withdrawals=body.withdrawals.map(({index,validatorIndex,address,amount})=>
    bytes(encodeRlp([minimal(index),minimal(validatorIndex),address,minimal(amount)])));
  Object.assign(header,{transactions:body.transactions.map(x=>keccak256(x)),withdrawals:body.withdrawals,
    transactionsRoot:orderedEnvelopeRoot(body.transactions.map(bytes)),
    withdrawalsRoot:orderedEnvelopeRoot(withdrawals),blockAccessListHash:keccak256(access),
    requestsHash:'0x'+sha(Buffer.alloc(0))});
  checked(header,pin.hash,n);
  const payload={parent_hash:header.parentHash,fee_recipient:header.miner,state_root:header.stateRoot,
    receipts_root:header.receiptsRoot,logs_bloom:header.logsBloom,prev_randao:header.mixHash,
    block_number:decimal(n),gas_limit:decimal(header.gasLimit),gas_used:decimal(header.gasUsed),
    timestamp:decimal(header.timestamp),extra_data:header.extraData,base_fee_per_gas:decimal(header.baseFeePerGas),
    block_hash:header.hash,transactions:body.transactions,blob_gas_used:decimal(header.blobGasUsed),
    excess_blob_gas:decimal(header.excessBlobGas),block_access_list:access,slot_number:decimal(header.slotNumber),
    withdrawals:body.withdrawals.map(w=>({index:decimal(w.index),validator_index:decimal(w.validatorIndex),
      address:w.address,amount:decimal(w.amount)}))};
  const view={data:{message:{payload,parent_beacon_block_root:header.parentBeaconBlockRoot,
    execution_requests:{deposits:[],withdrawals:[],consolidations:[],builder_deposits:[],builder_exits:[]}}}};
  // The two controls have no execution requests. Require the entire SSZ
  // representation to match, including all variable offsets and the witness.
  const result=serialize({header,body,witness},view);
  assert.ok(input.equals(result.input),'different execution input');
  return {views:{chain:'0xaa36a7',header,parent,payload:view},requestRoot:result.requestRoot,
    inputSha256:result.sha256};
}

export function fromMember(raw,n){
  const pin=fixtures[n];
  assert.ok(pin && raw.length===pin.bytes && sha(raw)===pin.digest);
  const items=Object.values(JSON.parse(raw.toString('utf8')));
  assert.equal(items.length,1);
  const [item]=items,meta=item._info.metadata.witness_generator;
  assert.ok(meta.schemaVersion===3 && meta.network==='sepolia' && meta.blockHash===pin.hash &&
    meta.statelessInputSchemaId==='0x1501' && item.network==='Amsterdam' && item.engineNewPayloads.length===1);
  const field=item.engineNewPayloads[0].statelessInputBytes;
  const input=bytes(field);
  assert.equal(addressHex(input),field);
  assert.equal(input.length,meta.statelessInputByteLength);
  return staticBlock(input,n);
}

export function reconstruct(witnesses,destination){
  [witnesses,destination]=separate(witnesses,destination);
  directory(witnesses);
  assert(!existsSync(destination));
  mkdirSync(destination,{mode:0o700});
  const records=[];
  for(const {number} of blocks){
    const source=join(witnesses,String(number)),dest=join(destination,String(number));
    directory(source);
    const raw=snapshot(join(source,'external.json'),fixtures[number].bytes);
    const {views,requestRoot,inputSha256}=fromMember(raw,number);
    directory(dest,true);
    const files={};
    for(const [key,value] of Object.entries(views)){
      const data=json(value);
      assert.ok(data.length<=1048576);
      files[key]=sha(data);
      persist(join(dest,key+'.json'),data);
    }
    records.push({block:number,memberSha256:sha(raw),files,requestRoot,inputSha256});
  }
  const {report}=identify(destination);
  return {scope:'STATIC_INPUT_VIEWS_ONLY',network:false,executionRpc:false,beaconPayloadResponse:false,
    synthesized:true,records,references:report,...limits};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    assert.equal(process.argv.length,4);
    console.log(JSON.stringify(reconstruct(process.argv[2],process.argv[3]),null,2));
  }catch{
    console.error('INCOMPLETE. Use the two exact pinned members and a new output directory.');
    process.exitCode=2;
  }
}
