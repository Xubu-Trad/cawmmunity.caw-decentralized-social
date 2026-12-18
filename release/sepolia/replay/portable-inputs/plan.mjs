// Describe the next missing historical records. No network, signing or file writes.
// A verifier can hand these read names to any archival operator, without disclosing
// an address under review, a transaction intent or local recovery information.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {blocks} from './ancestry.mjs';
import {addresses,census,payload} from './prestate.mjs';
import {branches,needed,pathKeys} from './branches.mjs';
import {serialize} from './serialize.mjs';

const {keccak256,decodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const emptyCode=keccak256('0x');

export async function plan(block,folder){
  const t=blocks.find(x=>x.number===block);
  assert.ok(t,'unsupported block');
  const now=Math.floor(Date.now()/1000);
  const slot=t.slot-1;
  const list=[];
  function take(id,method,params){
    const name=id+'.json',file=join(folder,name);
    if(existsSync(file))return decode(snapshot(file));
    list.push({name,method,params});
  }
  const batch=stage=>({status:'INCOMPLETE',block,stage,network:false,requests:list});
  const network=take('chain','eth_chainId',[]);
  const h=take('header','eth_getBlockByHash',[t.hash,false]);
  const body=take('payload','GET',['/eth/v1/beacon/execution_payload_envelopes/'+slot]);
  if(list.length)return batch('block');
  assert.equal(network,'0xaa36a7');
  const options={now,maxAgeSeconds:now,maxFutureSeconds:0};
  const selected=verifySepoliaHeader(h,{...options,number:block,hash:t.hash});
  assert.equal(selected.timestamp,1655733600+12*slot);
  payload(body,h);
  const raw=body.data.message.payload.block_access_list;
  const items=addresses(raw,h.blockAccessListHash);
  const rows=decodeRlp(raw);
  const parent=take('parent','eth_getBlockByHash',[h.parentHash,false]);
  const selector={blockHash:h.parentHash,requireCanonical:true};
  const proofs=[];
  for(const [i,{address,keys}] of items.entries()){
    for(let j=0;j===0 || j<keys.length;j+=8){
      const storageKeys=keys.slice(j,j+8);
      const proof=take('proof-'+i+'-'+j,'eth_getProof',[address,storageKeys,selector]);
      proofs.push({address,storageKeys,proof,i});
    }
  }
  if(list.length)return batch('parent and proof paths');
  const {stateRoot}=verifySepoliaHeader(parent,{...options,number:block-1,hash:h.parentHash});
  const codes=new Map(),records=new Map(),state=new Set();
  for(const {address,storageKeys,proof,i} of proofs){
    const account=inspectEthereumStateProof(proof,{address,storageKeys,stateRoot});
    branches(address,rows[i][1],proof.storageProof,records);
    proof.accountProof.forEach(v=>state.add(v));
    for(const s of proof.storageProof)s.proof.forEach(v=>state.add(v));
    if(account.accountExists && account.codeHash!==emptyCode && !codes.has(account.codeHash)){
      codes.set(account.codeHash,address);
    }
  }
  for(const [hash,address] of codes)take('code-'+hash,'eth_getCode',[address,selector]);
  for(const {address,key,hash} of pathKeys(needed(records,state))){
    take('sibling-'+hash,'eth_getProof',[address,[key],selector]);
  }
  if(list.length)return batch('code and deletion siblings');
  const checked=await census(block,'files',folder);
  const encoded=serialize(checked,body);
  return {status:'PASS_WITHIN_SCOPE',stage:'input checks only',network:false,requests:[],
    block,requestRoot:encoded.requestRoot,inputSha256:encoded.sha256,
    initialTrustEstablished:false,executionVerified:false,operatorIndependenceEstablished:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [height,folder,...extra]=process.argv.slice(2);
    assert.ok(folder && !extra.length);
    const r=await plan(Number(height),resolve(folder));
    console.log(JSON.stringify(r,null,2));
    if(r.status==='INCOMPLETE')process.exitCode=2;
  }catch{
    console.error('INCOMPLETE. Use one of the fixed heights and verify every file from the selected operator.');
    process.exitCode=1;
  }
}
