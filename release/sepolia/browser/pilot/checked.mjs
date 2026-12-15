// Rehearsal only. A failed attempt never releases a sponsored authorization.
// An ordinary token call that consumed its exact EOA nonce is a different case.
import {Transaction,keccak256,getAddress,decodeRlp} from 'ethers';
import {singletonEvidence,encodeHeader} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {localReceipt} from '../adapter/receipts.mjs';
import {chain,isHash,requireOk as need} from '../adapter/wallet.mjs';
import {directId} from './flight.mjs';

export async function checkedLocal({rpc,record,saved}){
  need(isHash(saved.hash) && await rpc('eth_chainId',[])===chain,'Wrong receipt request');
  const hint=await rpc('eth_getTransactionReceipt',[saved.hash]);
  if(!hint)return null;
  const b=await rpc('eth_getBlockByHash',[hint.blockHash,false]);
  encodeHeader(b);
  need(b.hash===hint.blockHash && Number.isSafeInteger(Number(b.number)) &&
    Number(b.number)>record.checkpoint.number,'Receipt header missing');
  const {txBytes,receipt}=await singletonEvidence(rpc,b,saved.hash);
  const tx=Transaction.from(txBytes);
  need(tx.isSigned() && tx.hash===saved.hash && tx.chainId===11155111n &&
    (!tx.type || parseInt(receipt.slice(2,4),16)===tx.type) && tx.from===getAddress(saved.sender) &&
    tx.to===getAddress(saved.to) && tx.value===0n && keccak256(tx.data)===saved.callHash,
    'Signed submission differs from review');
  if(saved.envelope)need(tx.type===0 && directId(tx)===saved.envelope,'Wallet quote changed');
  if(saved.kind==='direct')need(tx.type===0 && directId(tx)===saved.digest &&
    tx.to===getAddress(record.contracts.TestCaw.address),'Mismatched direct submission');
  const [status,,,logs]=decodeRlp(tx.type?'0x'+receipt.slice(4):receipt);
  if(status==='0x01'){
    const result=await localReceipt({rpc,record,saved});
    need(result?.hash===b.hash,'Receipt moved');
    return result;
  }
  need(status==='0x' && Array.isArray(logs) && !logs.length,'Unknown receipt status');
  const parent=await rpc('eth_getBlockByHash',[b.parentHash,false]);
  encodeHeader(parent);
  need(parent.hash===b.parentHash && BigInt(parent.number)+1n===BigInt(b.number) &&
    (await rpc('eth_getBlockByNumber',[b.number,false]))?.hash===b.hash &&
    await rpc('eth_chainId',[])===chain,'Chain changed');
  return {reverted:true,block:Number(b.number),hash:b.hash,finalized:false,executionReplayed:false,reports:[]};
}
