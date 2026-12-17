// Request the union of the funding paths before choosing a name. Offline
// proof verification only. No address book, log-in or wallet supplied by
// the original builder. Never upload the files or operator queries.
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {input} from '../state/state.mjs';
import {verifiedPaths} from '../state/account.mjs';
import {inventoryRequests} from '../state/plan.mjs';
import {holdingById} from '../state/read.mjs';
import {flags,recover} from './recover.mjs';
import {headerFrames} from './reconcile.mjs';

function trace(files,proofs,{point,end,tip,binding}){
  need(Number.isSafeInteger(point)&&point>=5&&point<=end,'point');
  need(Array.isArray(proofs)&&proofs.length<=32,'proof files');
  const history=recover(files,{end,tip,binding,points:[point],includePrograms:true});
  const book=history.views.get(point);
  const headers=headerFrames(history,point);
  return {history,headers,book};
}

function plan(files,proofs,pins,localTrial){
  const {history,headers,book}=trace(files,proofs,pins);
  return inventoryRequests(headers,history.pairs,proofs,pins,book.records,{localTrial});
}
export const requests=(files,proofs,pins)=>plan(files,proofs,pins,false);
export const trialRequests=(files,proofs,pins)=>plan(files,proofs,pins,true);

const amounts=['tokenId','owner','Epoch','Credit','Stake','Direct','Rewards','Pending'];
const totals=['totalCredit','totalStaked','escrow'];

function audit(files,proofs,pins,localTrial){
  // A complete route doesn't imply agreement. Read each amount independently.
  const {history,headers,book}=trace(files,proofs,pins);
  const {pairs:roles}=history;
  const {access,count,zeros}=verifiedPaths(headers,roles,proofs,pins,localTrial);
  need(book.records.size>0&&book.records.size*6+5<=count,'missing principal data');
  let credit=0n,stake=0n;
  for(const [id,expected] of book.records){
    const {account,pool,walletTokens}=holdingById(access,roles,id);
    need(amounts.every(k=>account[k]===expected[k]),'account discrepancy');
    need(totals.every(k=>pool[k]===book.pool[k])&&walletTokens===book.walletTokens,'aggregate discrepancy');
    credit+=BigInt(account.Credit);
    stake+=BigInt(account.Stake);
  }
  need(credit===BigInt(book.pool.totalCredit)&&stake===BigInt(book.pool.totalStaked),'coverage');
  return {scope:'LOCAL_RECEIPT_NAME_INVENTORY',point:pins.point,end:pins.end,
    registeredAtPoint:book.records.size,receiptsThroughPoint:book.receipts,
    postsThroughPoint:book.posts,allReceiptNamesCompared:true,totalsMatch:true,
    roles:roles.length,checkedSlots:count,retainedZeroRecords:zeros,
    format:localTrial?'TRIAL_PATHS':'ETH_GET_PROOF',
    queriedName:false,unknownStorageKeysExcluded:false,nonceCompared:false,
    writeEnabled:false,...flags};
}

export const verify=(files,proofs,pins)=>audit(files,proofs,pins,false);
export const verifyTrial=(files,proofs,pins)=>audit(files,proofs,pins,true);

function read(paths,budget){
  return paths.map(f=>{
    const part=input(f);
    budget-=part.length;
    need(budget>=0,'file budget');
    return part;
  });
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [verb,p,n,tip,binding,...files]=process.argv.slice(2);
    const i=files.indexOf('--');
    need(['plan','trial-plan','check','trial-check'].includes(verb)&&
      [p,n].every(x=>/^[1-9][0-9]{0,3}$/.test(x))&&
      i>0&&i<=64&&i===files.lastIndexOf('--')&&files.length<=i+33,'arguments');
    const pins={point:Number(p),end:Number(n),tip,binding};
    const records=read(files.slice(0,i),32*1024*1024);
    const proofs=read(files.slice(i+1),16*1024*1024);
    if(verb.endsWith('plan')){
      const batch=(verb==='plan'?requests:trialRequests)(records,proofs,pins);
      if(batch.length)process.stdout.write(batch.map(x=>JSON.stringify(x)+'\n').join(''));
      else console.error('No pending requests. Check all accounts before disconnecting.');
    }else{
      const report=(verb==='check'?verify:verifyTrial)(records,proofs,pins);
      console.log(JSON.stringify(report,null,2));
    }
  }catch{
    console.error('INCOMPLETE. Check the pinned chain, receipts, program identities and funding paths.');
    process.exitCode=2;
  }
}
