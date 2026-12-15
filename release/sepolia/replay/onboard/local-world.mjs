// Test-only partial worlds from disposable Anvil captures. These are not
// witnesses of the Anvil state roots and must never enter the Sepolia path.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {word} from '../../observer/state.mjs';
import {fixture} from '../portable/fixture.mjs';

const {concat,id,keccak256}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const mapping=(name,slot)=>keccak256(concat([id(name),word(slot)]));

function accounts(reads,hash,registry){
  const result={};
  for(const [[method,params],answer] of reads){
    if(method!=='eth_getProof' || params.at(-1).blockHash!==hash)continue;
    const {address,nonce,balance,codeHash,storageProof}=answer;
    const account=result[address.toLowerCase()]??={nonce,balance,codeHash,slots:{}};
    assert.deepEqual([account.nonce,account.balance,account.codeHash],[nonce,balance,codeHash]);
    for(const {key,value} of storageProof)assert.equal(account.slots[key]??=value,value);
  }
  // The original call transcript resolved names by checking their hash
  // preimages, so it omitted the short-string storage words used by usernameOf.
  // Supply only these disposable fixture strings and only for present owners.
  const {slots}=result[registry];
  for(const name of ['nightjar','evergreen']){
    if(!BigInt(slots[mapping(name,2)]??0))continue;
    const value='0x'+Buffer.from(name).toString('hex').padEnd(62,'0')+
      (name.length*2).toString(16).padStart(2,'0');
    assert.equal(BigInt(slots[mapping(name,7)]??=value),BigInt(value));
  }
  return result;
}

export async function localWorld(op){
  const {rpc:discard,...context}=await fixture(op,false);
  const {execution,record}=context;
  const tape=JSON.parse(readFileSync(join(process.env.CAW_RECOVERY_DATA,op+'.json')));
  const reads=tape.reads.map(([key,answer])=>[JSON.parse(key),answer]);
  const [block,parent]=reads.filter(([[method]])=>method==='eth_getBlockByHash')
    .map(([,b])=>b).slice(tape.distance);
  assert.equal(parent.hash,execution.ParentHash);
  assert.equal(block.hash,execution.Hash);
  const registry=record.contracts.CawUsernameRegistration.address.toLowerCase();
  const input=JSON.stringify([parent,block].map(h=>accounts(reads,h.hash,registry)));
  const worlds=JSON.parse(execFileSync('go',['run','-mod=readonly','../portable/testdata/canonical.go'],{
    input,timeout:120000,encoding:'utf8',maxBuffer:8*1048576,
    cwd:fileURLToPath(new URL('../geth/',import.meta.url)),
    env:{...process.env,GOPROXY:'off',GOWORK:'off',GOTOOLCHAIN:'local',GOFLAGS:'',CGO_ENABLED:'0'}
  }));
  const state=new Set();
  for(const world of worlds)for(const a of Object.values(world.Accounts)){
    for(const nodes of [a.AccountProof,...Object.values(a.Slots)])
      for(const node of nodes)state.add(node);
  }
  const codes=new Set(reads.filter(([[method]])=>method==='eth_getCode').map(([,code])=>code));
  assert.equal(codes.size,4);
  const header=({hash,number,timestamp},world)=>({hash,number,timestamp,stateRoot:world.Root});
  const before=header(parent,worlds[0]),after=header(block,worlds[1]);
  execution.ParentState=before.stateRoot;
  execution.StateRoot=after.stateRoot;
  return {context,world:{before,after,state:[...state],codes:[...codes]}};
}
