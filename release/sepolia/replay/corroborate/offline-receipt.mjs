// Browser adapter. The caller supplies the approved block, transaction and
// trust root outside the stored data. The normal verifier owns its clock.
import {verifyFinalizedReceipt} from './public.mjs';
const ok=(condition,message)=>{if(!condition)throw Error(message);};
export function archiveReader({block,parent,txs,rows,proof}){
  const hashes=block.transactions;
  ok(Array.isArray(hashes)&&hashes.length>0&&hashes.length<=512&&
    txs.length===hashes.length&&rows.length===hashes.length&&
    new Set(hashes).size===hashes.length,'Incomplete stored block');
  const positions=new Map(hashes.map((h,i)=>[h,i]));
  const rpc=async(method,[id])=>{
    switch(method){
      case 'eth_chainId':return '0xaa36a7';
      case 'eth_getBlockByNumber':return id===block.number?block:null;
      case 'eth_getBlockByHash':return id===block.hash?block:id===parent.hash?parent:null;
      case 'eth_getTransactionReceipt':return rows[positions.get(id)]??null;
      case 'eth_getRawTransactionByHash':return txs[positions.get(id)]??null;
      default:throw Error('Unsupported offline read');
    }
  };
  return async({root,txHash,blockHash})=>{
    ok(positions.has(txHash)&&blockHash===block.hash,'Selection absent from this archive');
    const answer=await verifyFinalizedReceipt({rpc,root,txHash,blockHash,proof});
    return Object.freeze({scope:'HISTORICAL_RECEIPT_ONLY',height:answer.Block,hash:answer.Hash,
      transactions:answer.Transactions,stateRoot:answer.StateRoot,parentStateRoot:answer.ParentState,
      index:Number(answer.Selected.transactionIndex),transaction:answer.Selected.transactionHash,
      status:answer.Selected.status,logs:answer.Selected.logs.length,expires:answer.expires,
      executionReplayed:false,liveCanonicality:false,independentTrust:false,
      deploymentEnabled:false,signingEnabled:false});
  };
}
