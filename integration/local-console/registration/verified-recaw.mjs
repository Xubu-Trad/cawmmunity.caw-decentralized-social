import {Interface,Transaction,getAddress} from 'ethers';
import {capturePostCapsule} from './post-capsule.mjs';
import {verifyPostCapsule} from './verify-post-capsule.mjs';
import {verifyCredits} from './verify-action-credits.mjs';
import {verifyPublicationBranch} from './publication-ancestor.mjs';

const iface=new Interface([
  'event ReCAWed(bytes32 indexed post,address indexed payer,address indexed author,string name,uint256 eligible)',
  'event Credit(address indexed staker,uint256 weight,uint256 amount)',
  'function recaw(string,bytes32,address[],(uint256,bytes,bytes,bytes))'
]);
export const recawTopic=iface.getEvent('ReCAWed').topicHash;

// completeFeedLogs supplies transaction bytes and logs from the same root-checked receipt.
export async function verifiedRecaw(rpc,log,contracts,targets){
  const event=iface.parseLog(log).args;
  if(!targets.has(event.name))return null;
  const tx=Transaction.from(log.txBytes);
  const call=iface.parseTransaction({data:tx.data});
  if(tx.hash!==log.transactionHash||tx.chainId!==1337n||tx.to!==getAddress(contracts.recaw.address)||
     tx.from!==event.payer||call?.name!=='recaw'||call.args[0]!==event.name||call.args[1]!==event.post)
    throw Error('Signed reCAW disagrees with its event.');
  const logs=log.receiptLogs.map(([address,topics,data])=>({address:getAddress(address),topics,data}));
  const events=logs.filter(l=>l.address===tx.to).map(l=>iface.parseLog(l));
  if(events.pop()?.name!=='ReCAWed'||events.length!==call.args[2].length)throw Error('Incomplete reCAW credits.');
  const receipt=await rpc('eth_getTransactionReceipt',[event.post]);
  if(!receipt)throw Error('Missing original publication.');
  await verifyPublicationBranch(rpc,log,receipt);
  const archive=await capturePostCapsule(rpc,receipt.blockHash,event.post);
  const original=verifyPostCapsule(archive,receipt.blockHash,event.post);
  if(original.author!==event.author)throw Error('Original author disagrees with reCAW.');
  const credits=verifyCredits({rc:{logs},tokenAddress:getAddress(contracts.token.address),payer:tx.from,
    recipient:event.author,requested:call.args[2],events,eligible:event.eligible,direct:'2000',poolShare:'2000'});
  return {kind:'recaw',hash:tx.hash,blockHash:log.blockHash,name:event.name,body:original.body,
    originalHash:event.post,originalName:original.name,author:event.author,authorCredit:'2000.0',
    credits:credits.map(c=>({staker:c.wallet,amount:c.amount,weight:c.stake}))};
}
