// Recover the one conservative path absent from the two original witnesses.
// A different block supplies a candidate *byte string*, never authority for
// any earlier state, address, transaction, outcome or chain of signatures.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {word} from '../../observer/state.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {extractMember} from '../independent/extract.mjs';
import {fixtures} from '../independent/fixtures.mjs';
import {unpack as target} from '../independent/restore.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {producer,Missing} from './trie.mjs';
import {checked,sha,json} from './references.mjs';

const {keccak256,encodeRlp,decodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
export const child='0x8b80e90907592819ccf3995df0de957edea894cd42b77cce30e48c720e5272df';
const height=12333044;
const pin=fixtures[height];
const address='0xc29f28eb1f8e64733f0c95d24fb9aab9517370b7';
const alternatives=[
  {block:12333074,bytes:9109078,digest:'f843339bca68ea76991199ac347e264ae952098e22959da56e55cea7bb8ece32',
    hash:'0x6d2696e1605cd586e768b17bb2a22ecdc62bb278a11db272af8e2a72ca132ebb',
    timestamp:'0x6b1f55bc',slotNumber:'0xb3e75d',
    parentBeaconBlockRoot:'0x49a07a7aafe3dcb4bc96d83d7701ce254f99a8d66cf5d64ce508ea87ae2bbb0d'},
  {block:12333097,bytes:8608755,digest:'fd785aee1855ff9a58cc6b53a2a87c47ccc973b83af1f324902e18337f140194',
    hash:'0x61a1384593c239fb5b5f30b4f62e6939487c7850740241a86b181286e4113e76',
    timestamp:'0x6b1f56dc',slotNumber:'0xb3e775',
    parentBeaconBlockRoot:'0xa5645551aca6ffdf734a910a4929a497d699500f3896e42437a2039404b1658b'}
];

export async function extractNeighbor(block,batch,output){
  const record=alternatives.find(v=>v.block===block);
  assert(record);
  return extractMember(block,batch,output,{...pin,...record});
}

function openNeighbor(bytes){
  const digest=sha(bytes);
  const record=alternatives.find(v=>v.bytes===bytes.length && v.digest===digest);
  assert(record,'unexpected member');
  // This JSON is digest-pinned before parsing. Only the witness of its
  // stateless input is used. Ignore all expected payload results.
  const entries=Object.values(JSON.parse(bytes.toString('utf8')));
  assert.equal(entries.length,1);
  const [{engineNewPayloads:payloads,_info}]=entries;
  assert.equal(_info.metadata.witness_generator.blockHash,record.hash);
  assert.equal(payloads.length,1);
  const data=payloads[0].statelessInputBytes;
  assert.ok(data.startsWith('0x') && data.length%2===0);
  const raw=Buffer.from(data.slice(2),'hex');
  assert.equal(2+2*raw.length,data.length);
  const view=unpack(raw,{...record,number:'0x'+record.block.toString(16)});
  return {record,state:view.witness.state};
}

// Only an odd-length terminal path with 63 remaining nibbles, starting
// with 3, is eligible. At depth two the a3 branch has already consumed
// that 3. Re-encode the suffix as an even terminal path and check Keccak.
// No account from the other block is substituted into the target proof.
export function relocate(nodes,commitment){
  assert.ok(Array.isArray(nodes) && nodes.length>0 && nodes.length<=65536);
  assert.match(commitment,/^0x[0-9a-f]{64}$/);
  const matches=[];
  for(const encoded of nodes){
    if(encoded.length<70 || encoded.length>146)continue;
    const pair=decodeRlp(encoded);
    if(pair.length!==2 || typeof pair[0]!=='string' || !/^0x33[0-9a-f]{62}$/.test(pair[0]))continue;
    const node=encodeRlp(['0x20'+pair[0].slice(4),pair[1]]);
    if(keccak256(node)!==commitment)continue;
    assert.equal(encoded,encodeRlp(pair));
    const value=decodeRlp(pair[1]);
    assert.ok(typeof value==='string' && /^0x(?:[0-9a-f]{2}){1,32}$/.test(value));
    assert.ok(!value.startsWith('0x00') && encodeRlp(value)===pair[1]);
    matches.push({node,sourceHash:keccak256(encoded)});
  }
  assert.equal(matches.length,1,'expected a unique committed leaf');
  return matches[0];
}

export function derive(source){
  const block=join(source,'blocks',String(height));
  const header=decode(snapshot(join(block,'header.json')));
  checked(header,pin.hash,height);
  const parent=checked(decode(snapshot(join(block,'parent.json'))),header.parentHash,height-1);
  const original=snapshot(join(source,'witness',String(height),'external.json'),pin.bytes);
  const {witness}=target(original,header);
  assert.deepEqual(witness.headers,[parent.rlp]);
  const key=word(386);
  assert.equal(keccak256(key).slice(2,4),'a3');
  const earlier=producer(parent.stateRoot,witness);
  assert.throws(()=>earlier.response(address,[key]),e=>e instanceof Missing && e.kind==='node' && e.digest===child);
  const {record,state}=openNeighbor(snapshot(join(source,'neighbor.json'),10*1048576));
  const {node,sourceHash}=relocate(state,child);
  const joined=producer(parent.stateRoot,{...witness,state:[...witness.state,node]});
  // The producer verifies the complete account and storage proof with
  // inspectEthereumStateProof. The regular file reader checks it again.
  const proof=joined.response(address,[key]);
  assert.equal(proof.storageProof[0].proof.filter(x=>x===node).length,1);
  const bytes=json(proof);
  const evidence={sourceBlock:record.block,sourceSha256:record.digest,sourceNode:sourceHash,
    path:'a3',queryIndex:386,remainingNibbles:[63,62],requiredChild:child,
    parentRoot:parent.stateRoot,proofSha256:sha(bytes),neighborExecutionVerified:false,
    providerProofInput:false,network:false};
  return {bytes,evidence};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [option,n,file,out,...args]=process.argv.slice(2);
    assert.ok(option==='--extract' && out && !args.length);
    console.log(JSON.stringify(await extractNeighbor(Number(n),resolve(file),resolve(out))));
  }catch{
    console.error('INCOMPLETE. Use one of the two fixed neighbors, the pinned batch and a new file.');
    process.exitCode=2;
  }
}
