import {keccak256,Transaction,decodeRlp,getAddress} from 'ethers';
import {encodeHeader,singletonEvidence} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {accountChange} from '../../replay/account-change.mjs';
import {chain,isHash,requireOk} from './wallet.mjs';

// Public callers pass the existing browser transaction verifier and fresh
// finality inputs. An untrusted relay cannot supply a result or an anchor.
export async function finalized({verifier,rpc,record,root,proof,saved,blockHash}){
  const execution=await verifier.verifyFinalizedReceipt({rpc,root,proof,txHash:saved.hash,blockHash});
  bind(execution,saved);
  const reports=await changes(execution,saved,record,rpc,false);
  requireOk(Math.floor(Date.now()/1000)<execution.expires,'Finality update expired.');
  return {block:execution.Block,hash:execution.Hash,finalized:true,executionReplayed:false,reports};
}
function bind(execution,saved){
  requireOk(execution.sender===getAddress(saved.sender) && execution.to===getAddress(saved.to) &&
    execution.value===0n && keccak256(execution.data)===saved.callHash,'Signed transaction differs from review.');
}
async function changes(execution,saved,record,rpc,localAnvil){
  const reports=[];
  for(const name of saved.names)reports.push(await accountChange({
    execution,txHash:saved.hash,record,name,rpc,localAnvil}));
  requireOk((await rpc('eth_getBlockByNumber',[execution.Selected.blockNumber,false]))?.hash===execution.Hash &&
    await rpc('eth_chainId',[])===chain,'Receipt block changed.');
  return reports;
}

// Test entry only. A single Anvil transaction per block, no public finality.
export async function localReceipt({rpc,record,saved}){
  requireOk(await rpc('eth_chainId',[])===chain && isHash(saved.hash),'Invalid local receipt.');
  const rc=await rpc('eth_getTransactionReceipt',[saved.hash]);
  if(!rc)return null;
  const b=await rpc('eth_getBlockByHash',[rc.blockHash,false]);
  requireOk(b.hash===rc.blockHash,'Receipt header missing.');
  const parent=await rpc('eth_getBlockByHash',[b.parentHash,false]);
  encodeHeader(parent);
  requireOk(parent.hash===b.parentHash && BigInt(parent.number)+1n===BigInt(b.number),'Parent mismatch.');
  const {txBytes,receipt}=await singletonEvidence(rpc,b,saved.hash);
  const tx=Transaction.from(txBytes);
  requireOk(tx.isSigned() && tx.hash===saved.hash && tx.chainId===11155111n &&
    (!tx.type || parseInt(receipt.slice(2,4),16)===tx.type),'Signature or type mismatch.');
  const [status,,,events]=decodeRlp(tx.type?'0x'+receipt.slice(4):receipt);
  requireOk(status==='0x01','Mined transaction reverted.');
  const execution={sender:tx.from,to:tx.to,value:tx.value,data:tx.data,Hash:b.hash,Block:Number(b.number),
    ParentHash:parent.hash,ParentState:parent.stateRoot,StateRoot:b.stateRoot,Transactions:1,OtherEmitters:[],
    Selected:{transactionHash:tx.hash,transactionIndex:'0x0',blockHash:b.hash,blockNumber:b.number,status:'0x1',
      logs:events.map(([address,topics,data])=>({address,topics,data}))}};
  bind(execution,saved);
  const reports=await changes(execution,saved,record,rpc,true);
  return {block:execution.Block,hash:b.hash,finalized:false,executionReplayed:false,reports};
}
