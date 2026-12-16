// Exercise both static inputs and optionally compare the separately
// obtained RPC and beacon views. These checks do not perform execution.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {fixtures} from '../independent/fixtures.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {bodyFiles,checked,limits,sha,json} from './references.mjs';
import {staticBlock,fromMember} from './static.mjs';

const {getAddress}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
function normalize(value){
  const p=JSON.parse(JSON.stringify(value));
  p.fee_recipient=getAddress(p.fee_recipient);
  for(const row of p.withdrawals)row.address=getAddress(row.address);
  return p;
}
export function compare(views,other,b){
  const {header,parent}=views;
  const remote=bodyFiles(other,b,[]);
  const prior=decode(snapshot(join(other,String(b.number),'parent.json')));
  assert.equal(checked(remote.header,b.hash,b.number).rlp,checked(header,b.hash,b.number).rlp);
  assert.equal(checked(prior,header.parentHash,b.number-1).rlp,checked(parent,header.parentHash,b.number-1).rlp);
  const live=decode(remote.files.payload).data.message;
  const local=views.payload.data.message;
  assert.equal(live.parent_beacon_block_root,local.parent_beacon_block_root);
  assert.deepEqual(JSON.parse(JSON.stringify(live.execution_requests)),local.execution_requests);
  const x=live.payload,y=local.payload;
  const plain=JSON.parse(JSON.stringify(x));
  const differingBeforeNormalization=Object.keys(y).filter(key=>!isDeepStrictEqual(plain[key],y[key]));
  assert.deepEqual(normalize(x),normalize(y));
  return {sameHeaders:true,sameRequests:true,samePayloadAfterAddressNormalization:true,
    fields:Object.keys(y).length,differingBeforeNormalization};
}

export function checkStatic(dir,other){
  const report={scope:'STATIC_RECONSTRUCTION_CONTROLS_ONLY',...limits,blocks:[]};
  for(const b of blocks){
    const file=join(dir,String(b.number),'external.json');
    const bytes=snapshot(file,fixtures[b.number].bytes);
    const {views,inputSha256}=fromMember(bytes,b.number);
    const text=Object.values(JSON.parse(bytes))[0].engineNewPayloads[0].statelessInputBytes;
    const input=Buffer.from(text.slice(2),'hex');
    assert.equal(inputSha256,sha(input));
    const p=62;
    const changes={format:0,chain:10,request:2,parentBeacon:18+8,parent:p,
      blockNumber:p+404,gasUsed:p+420,baseFee:p+440,blockHash:p+472,slot:p+532,
      transaction:p+input.readUInt32LE(p+504)+4,accessList:p+input.readUInt32LE(p+528)};
    for(const [key,offset] of Object.entries(changes)){
      const copy=Buffer.from(input);
      assert.ok(offset<copy.length);
      copy[offset]^=1;
      assert.throws(()=>staticBlock(copy,b.number),key);
    }
    const tainted=Buffer.from(bytes);
    tainted[tainted.length-1]^=1;
    assert.throws(()=>fromMember(tainted,b.number));
    const totals={height:b.number,negative:[...Object.keys(changes),'member digest'],
      synthesizedSha256:sha(json(views))};
    if(other)totals.comparison=compare(views,other,b);
    report.blocks.push(totals);
  }
  return report;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [source,other,...rest]=process.argv.slice(2);
    assert.ok(source && !rest.length);
    console.log(JSON.stringify(checkStatic(resolve(source),other&&resolve(other)),null,2));
  }catch{
    console.error('INCOMPLETE. Check the bytes of both historical members and any selected comparison folder.');
    process.exitCode=2;
  }
}
