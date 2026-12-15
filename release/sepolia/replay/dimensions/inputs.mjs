// A fixed, finite historical research set. #82 already selects the head
// (12339359) via a committed successor. A pin is not checkpoint provenance.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {extractMember} from '../independent/extract.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {sha} from '../diverse/engines.mjs';
import {rawFixture} from '../../pilot/witness.mjs';
const {decodeRlp,encodeRlp,keccak256,toQuantity}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const prefix=[
  [12332195,'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5','12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73'],
  [12333044,'0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4','9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d']
];
const batch={
  length:87024052,sha256:'baf0897d43ba92229b25f265476e339d826bdbe39e8e06201534803c0458621d'
};
const parentPins={
  12339356:{bytes:6057640,digest:'d3cd2d0181aaf91d6df5702fd262d59b3184f6624fa9e4703f5882ffc7d796c1',
    ssz:'d5b8854d654ca74c32a903f954ac22c66904377e244da2ad3280b29f247c6f2e',hash:'0xbea61d7e41b3fc876663517c22d71995389db0330414dc287633c28c8dd882bb'},
  12339357:{bytes:9409482,digest:'877bcdaa4fbc6c545a3172ad800f5dd613db3504834a0475d5c203885bd51215',
    ssz:'f8d3b3be979c137a8c40e0d8ebba3f8c5e61cda4b024e178da40a3deae93ce8d',hash:'0x28c589e44c957cf7e6ef95b7b110c978fd5e863786efc77422e1855b215c193d'},
  12339358:{bytes:8890640,digest:'6ab3eef534b6bb52c4a042aa4ea956fd21b37b9039a07693d667717b618f925c',
    ssz:'b48786fa60b5169a81491df39e6079df91ed4a9e293c966a6d5cc974243c742d',hash:'0x44d577de1e735bca9c979a8f89c2bcc7f51971acad6e83ea87e42f702e0a2f92'}
};

const fields=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty number '+
 'gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot blobGasUsed excessBlobGas '+
 'parentBeaconBlockRoot requestsHash blockAccessListHash slotNumber').split(' ');
export function decodeHeader(raw, expected){
  assert.equal(keccak256(raw),expected,'ancestor hash');
  const row=decodeRlp(raw);
  assert.equal(encodeRlp(row),raw);
  assert.equal(row.length,fields.length);
  const values=row.map((x,i)=>[7,8,9,10,11,15,17,18,22].includes(i)?toQuantity(x==='0x'?0n:BigInt(x)):x);
  const h={hash:expected,...Object.fromEntries(fields.map((k,i)=>[k,values[i]]))};
  assert.match(h.blockAccessListHash,/^0x[0-9a-f]{64}$/);
  return h;
}
export function parent(input,header){
  const raw=unpack(input,header).witness.headers.at(-1);
  const prev=decodeHeader(raw,header.parentHash);
  assert.equal(Number(prev.number)+1,Number(header.number),'height');
  return prev;
}

export async function prepare(samples,execution,archive,dir){
  const collect=[];
  for(const [n,hash,digest] of prefix){
    const header=JSON.parse(snapshot(join(samples,n+'.json'),2**20)).execution;
    const input=snapshot(join(samples,n+'.ssz'),16*2**20);
    assert.equal(header.hash,hash);
    assert.equal(Number(header.number),n);
    assert.equal(sha(input),digest);
    collect.push({header,input});
  }
  const group=[];
  let header=JSON.parse(snapshot(join(execution,'header.json'),2**20));
  assert.equal(header.hash,'0x13fa71601e1124af3b8fc4e8765422273a45710a3894ed6e916f11742a2f8aaa');
  assert.equal(Number(header.number),12339359);
  let input=rawFixture(snapshot(join(execution,'selected.json'),8934376));
  group.push({header,input});
  for(const n of [12339358,12339357,12339356]){
    header=parent(input,header);
    const pin={...batch,...parentPins[n]};
    assert.equal(header.hash,pin.hash);
    const path=join(dir,n+'-fixture.json');
    await extractMember(n,archive,path,pin);
    const rows=Object.values(JSON.parse(snapshot(path,pin.bytes)));
    assert.equal(rows.length,1);
    const [f]=rows, meta=f._info.metadata.witness_generator;
    assert.equal(meta.network,'sepolia');
    assert.equal(meta.schemaVersion,3);
    assert.equal(meta.blockHash,pin.hash);
    assert.equal(meta.slotNumber,Number(header.slotNumber));
    assert.equal(meta.statelessInputSchemaId,'0x1501');
    assert.equal(f.network,'Amsterdam');
    assert.equal(f.engineNewPayloads.length,1);
    input=Buffer.from(f.engineNewPayloads[0].statelessInputBytes.slice(2),'hex');
    assert.equal(input.length,meta.statelessInputByteLength);
    assert.equal(sha(input),pin.ssz);
    group.unshift({header,input});
  }
  return [...collect,...group];
}
