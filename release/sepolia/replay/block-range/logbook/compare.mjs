// Compare only after deriving the history. No account names, bodies,
// owners, absolute paths or archive contents are emitted on success or error.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {flags,recover,selected} from './recover.mjs';
import {transfer} from './verify.mjs';
import {checkStorage} from './storage.mjs';

const points=[7,13,17,19,20,25,97,98,99,169,170];
const digest=v=>createHash('sha256').update(JSON.stringify(v).replace(
  /[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex');
export function compare(history,ref,control,early,late){
  need(ref.scope==='LOCAL_EELS_CANCUN_REPLAY'&&control.scope==='LOCAL_TWO_EXECUTION_READERS','scope');
  need(history.tip===control.terminalHash&&history.end===170&&
    ref.blocksSha256===control.blocksSha256&&ref.nodesSha256===control.nodesSha256,'reference trial');
  assert.deepEqual(ref.views.map(v=>({height:v.height,sha256:digest(v)})),control.accountViews);
  assert.deepEqual(ref.views.map(v=>v.height),points);
  const reports=[];
  for(const v of ref.views){
    const x=history.views.get(v.height);
    assert.equal(x.head,v.head);
    assert.equal(x.gas,v.gas);
    assert.equal(x.receipts,v.transactions);
    assert.equal(x.reverted,v.reverted);
    assert.equal(x.walletTokens,v.walletTokens);
    assert.deepEqual(x.transfers,v.ownership);
    assert.deepEqual(x.pool,{totalCredit:v.totalCredit,totalStaked:v.totalStaked,escrow:v.escrow});
    assert.equal(x.records.size,Object.keys(v.names).length);
    for(const [name,a] of Object.entries(v.names)){
      assert.deepEqual(selected(history,v.height,name).account,a);
    }
    reports.push({point:v.height,names:x.records.size,posts:x.posts,moves:x.moves,
      receipts:x.receipts,failed:x.reverted,actions:x.applied});
  }
  const accounts=[];
  for(const [point,file] of [[97,early],[170,late]]){
    const {walletNonce,...report}=checkStorage(history,point,file);
    assert.equal(walletNonce,ref.views.find(v=>v.height===point).walletNonce);
    accounts.push(report);
  }
  transfer(history,19,20);
  const v=history.views.get(170);
  return {scope:'LOCAL_RECEIPT_RECONSTRUCTION_COMPARISON',blocks:history.end,receiptRoots:history.end,
    receipts:history.receipts,failed:v.reverted,applied:v.applied,moves:v.moves,ownershipEvents:v.transfers.length,
    originalWriterPreserved:true,postHeightMatched:true,fundedHandoffMatched:true,
    allControlViewsCompared:true,points:reports,accountStorage:accounts,nonceFromReceipts:false,
    source:'local projections and retained terminal proofs',...flags};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [tip,binding,early,late,reference,control,...parts]=process.argv.slice(2);
    need(parts.length>0&&parts.length<=64,'materials');
    let total=0;
    const h=recover(parts.map(p=>{
      const v=input(p);total+=v.length;need(total<=32*1024*1024,'file limits');return v;
    }),{end:170,tip,binding,points});
    const out=compare(h,JSON.parse(input(reference)),JSON.parse(input(control)),input(early),input(late));
    console.log(JSON.stringify(out,null,2));
  }catch{
    console.error('INCOMPLETE. Check the receipt inventory, program proof, historical comparison and state files.');
    process.exitCode=2;
  }
}
