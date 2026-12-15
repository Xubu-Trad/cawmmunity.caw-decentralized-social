// Test entry only. No Sepolia trust can derive from a node's 'latest'.
import {keccak256,Transaction} from 'ethers';
import {encodeHeader} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {collect} from '../continuity/evidence.mjs';
import {checkedLocal} from './checked.mjs';
import {directId} from './flight.mjs';
import {chain,isHash,requireOk as need} from '../adapter/wallet.mjs';
import {readAccount} from './account.mjs';

export async function snapshot(record,rpc,address,name){
  const b=await rpc('eth_getBlockByNumber',['latest',false]);
  encodeHeader(b);
  const tip={executionHash:b.hash,executionBlock:Number(b.number),stateRoot:b.stateRoot,
    executionTime:Number(b.timestamp),localAnvil:true};
  const state=await readAccount({record,rpc,tip,address,name});
  need((await rpc('eth_getBlockByNumber',['latest',false])).hash===b.hash,'Chain moved');
  return state;
}

// For an intent, only successful authenticated local inclusion clears uncertainty.
// An unrelated hash, a revert, an expired signature, absence within the window
// or an unavailable sponsor is not evidence of non-delivery.
export async function lookup(record,rpc,address,digest){
  need(isHash(digest) && await rpc('eth_chainId',[])===chain,'Invalid recovery request');
  const head=await rpc('eth_getBlockByNumber',['latest',false]);
  encodeHeader(head);
  let cursor=head;
  for(let i=0;i<64 && Number(cursor.number)>=record.checkpoint.number;i++){
    need(isHash(cursor.hash) && cursor.transactions.length<=32,'Unrecognized block');
    for(const hash of cursor.transactions){
      const raw=await rpc('eth_getRawTransactionByHash',[hash]);
      need(isHash(hash) && keccak256(raw)===hash,'Wrong transaction');
      const tx=Transaction.from(raw);
      if(!tx.isSigned() || tx.from!==address || tx.to!==record.contracts.TestCaw.address ||
        tx.type!==0 || tx.value!==0n || tx.chainId!==11155111n || directId(tx)!==digest)continue;
      const saved={hash,kind:'direct',digest,sender:address,to:tx.to,callHash:keccak256(tx.data),names:[]};
      const result=await checkedLocal({rpc,record,saved});
      need(result && result.hash===cursor.hash && Number(cursor.number)===result.block &&
        (await rpc('eth_getBlockByNumber',[head.number,false])).hash===head.hash,'Block moved');
      return {kind:'direct',digest,reverted:!!result.reverted,hash:result.hash,tx:hash,block:result.block,reports:[]};
    }
    const parent=await rpc('eth_getBlockByHash',[cursor.parentHash,false]);
    encodeHeader(parent);
    need(parent.hash===cursor.parentHash && BigInt(parent.number)+1n===BigInt(cursor.number),'Parent mismatch');
    cursor=parent;
  }
  const {report:r}=await collect({record,rpc,digest,anchor:head.hash});
  return {kind:'intent',digest,hash:r.blockHash,tx:r.txHash,block:r.block,reports:r.reports};
}
