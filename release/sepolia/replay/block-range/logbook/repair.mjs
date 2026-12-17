import {recover} from './recover.mjs';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

// A loss rehearsal. Strip three independent record types, then try a
// conflicting and a correct replacement in both orders. Does not establish
// separate custody. The original block and receipt inputs are never changed.
const pack=items=>Buffer.from(items.map(x=>JSON.stringify(x)).join('\n')+'\n');
function results(raw){
  return raw.toString('utf8').split(/\r?\n/).filter(Boolean)
    .map(x=>JSON.parse(x)).map(x=>x.jsonrpc==='2.0'?x.result:x);
}
export function rehearse(files,pins,missingBlock,missingReceipt){
  const good=recover(files,pins);
  const byType=files.flatMap(results);
  const wantedBlock=byType.filter(x=>Number(x.number)===missingBlock);
  const wantedReceipt=byType.filter(x=>Array.isArray(x)&&Number(x[0]?.blockNumber)===missingReceipt);
  const paths=byType.filter(x=>x.accountProof);
  need(wantedBlock.length===1&&wantedReceipt.length===1&&paths.length===4,'pristine inventory');
  const taken=[wantedBlock[0],wantedReceipt[0],paths[0]];
  const altered=structuredClone(taken);
  altered[0].stateRoot='0x'+'ee'.repeat(32);
  const event=altered[1].flatMap(row=>row.logs)[0];
  need(event,'expected event');
  event.data+='00';
  altered[2].accountProof.pop();
  const leftovers=byType.filter(row=>!taken.includes(row)).reverse()
    .map((result,id)=>({jsonrpc:'2.0',id,result}));
  const piles=[0,1,2].map(k=>pack(leftovers.filter((_,i)=>i%3===k)));
  const attempt=bits=>recover([...piles,pack(bits)],pins);
  const [block,batch,path]=taken;
  const refuse=(bits,reason)=>{
    assert.throws(()=>attempt(bits),{message:'missing valid '+reason});
  };
  refuse([batch,path],'block '+missingBlock);
  refuse([block,path],'receipts '+missingReceipt);
  refuse([block,batch],'four program paths');
  refuse([altered[0],batch,path],'block '+missingBlock);
  refuse([block,altered[1],path],'receipts '+missingReceipt);
  refuse([block,batch,altered[2]],'four program paths');
  const repaired=attempt([...altered,...taken]);
  assert.deepEqual(repaired,good);
  assert.deepEqual(attempt([...taken,...altered]),good);
  return {scope:'RECEIPT_INVENTORY_REPAIR',end:good.end,receipts:good.receipts,
    missingBlock,missingReceipt,missingAccountProofs:1,refusals:6,repairs:2,
    matchedViews:pins.points.length,independentCustody:false,transactionReplay:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [tip,binding,blocks,batches,paths,...extra]=process.argv.slice(2);
    need(!extra.length,'extra');
    const report=rehearse([blocks,batches,paths].map(p=>input(p)),{tip,binding,end:170,
      points:[7,13,17,19,20,25,97,98,99,169,170]},78,20);
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. Check the original three trial inventories and the two pins.');
    process.exitCode=2;
  }
}
