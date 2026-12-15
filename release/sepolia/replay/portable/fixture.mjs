// Tests only. Neither this adapter nor its constructed state roots belong in
// the public recovery path. Never send these local captures to an RPC service.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const {Transaction}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const operations=['register','deposit','stake','follow','like','recaw','unstake','withdraw','publish','move'];
const read=name=>JSON.parse(readFileSync(join(process.env.CAW_RECOVERY_DATA,name+'.json'),'utf8'));
const cache=new Map();

function compact(rows){
  const result={};
  for(const {address,nonce,balance,codeHash,storageProof} of rows){
    const fields={nonce,balance,codeHash};
    const account=result[address.toLowerCase()]??={...fields,slots:{}};
    for(const [k,v] of Object.entries(fields))assert.equal(account[k],v);
    for(const {key,value} of storageProof){
      assert.equal(account.slots[key]??=value,value,'inconsistent fixture slot');
    }
  }
  return result;
}

function syntheticRoots(op,reads,blocks){
  const groups=blocks.map(hash=>reads.filter(([k])=>{
    const [method,params]=JSON.parse(k);
    return method==='eth_getProof' && params[2].blockHash===hash;
  }).map(([,p])=>p));
  // Pass only account metadata and storage words to the pinned Go tool.
  // No original proofs, transaction signatures or account keys are inputs.
  const input=JSON.stringify(groups.map(compact));
  if(cache.get(op)?.input!==input){
    const output=execFileSync('go',['run','-mod=readonly','../portable/testdata/canonical.go'],{
      cwd:fileURLToPath(new URL('../geth/',import.meta.url)),input,encoding:'utf8',timeout:120000,
      env:{...process.env,GOPROXY:'off',GOWORK:'off',GOTOOLCHAIN:'local',GOFLAGS:'',CGO_ENABLED:'0'}
    });
    cache.set(op,{input,output});
  }
  return JSON.parse(cache.get(op).output).map(({Root,Accounts},i)=>{
    for(const response of groups[i]){
      const proof=Accounts[response.address.toLowerCase()];
      response.storageHash=proof.StorageHash;
      response.accountProof=proof.AccountProof;
      for(const slot of response.storageProof)slot.proof=proof.Slots[slot.key];
    }
    return Root;
  });
}

export async function fixture(op,synthetic=true){
  assert.ok(operations.includes(op));
  const {reads,record,index,distance}=read(op);
  const entries=method=>reads.filter(([key])=>JSON.parse(key)[0]===method).map(([,value])=>value);
  const [block,parent]=entries('eth_getBlockByHash').slice(distance);
  assert.equal(block.parentHash,parent.hash);
  const raw=entries('eth_getRawTransactionByHash')[index];
  const tx=Transaction.from(raw),receipts=entries('eth_getTransactionReceipt');
  const [StateRoot,ParentState]=synthetic?syntheticRoots(op,reads,[block.hash,parent.hash]):
    [block.stateRoot,parent.stateRoot];
  const execution={Selected:receipts[index],Sender:{Address:tx.from,NonceBefore:tx.nonce,NonceAfter:tx.nonce+1},
    OtherEmitters:receipts.filter((_,i)=>i!==index).flatMap(rc=>rc.logs.map(log=>log.address)),
    Hash:block.hash,ParentHash:parent.hash,Block:Number(block.number),Transactions:block.transactions.length,
    StateRoot,ParentState};
  const answers=new Map(reads);
  const rpc=async(method,params)=>{
    assert.ok(['eth_getProof','eth_getCode','eth_call'].includes(method));
    const value=answers.get(JSON.stringify([method,params]));
    assert.ok(value,'missing fixture '+method);
    return structuredClone(value);
  };
  return {execution,record,raw,rpc,timestamp:Number(block.timestamp),digest:read('controls').saved[op]};
}
