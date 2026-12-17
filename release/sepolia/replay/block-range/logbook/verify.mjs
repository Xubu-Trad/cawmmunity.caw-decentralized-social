// Offline, aggregate-only result for a reviewer who does not have the app,
// the original execution environment or an account export from the builder.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {recover,flags} from './recover.mjs';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {checkStorage} from './storage.mjs';
import {rehearse} from './repair.mjs';

export function transfer(history,previous,current){
  need(current===previous+1,'adjacent points');
  const from=history.views.get(previous),to=history.views.get(current);
  need(from&&to&&to.records.size===from.records.size&&from.records.size>=2,'views');
  const changes=to.transfers.slice(from.transfers.length);
  need(changes.length===1&&changes[0].Block===current,'expected one handoff');
  const [{ID,From,To}]=changes;
  const a=from.records.get(ID),b=to.records.get(ID);
  need(a?.owner===From&&b?.owner===To&&From!==To&&BigInt(b.Epoch)===BigInt(a.Epoch)+1n,'handoff');
  for(const k of ['Credit','Stake','Direct','Rewards','Pending']){
    need(a[k]===b[k]&&BigInt(b[k])>0n,'value across transfer');
  }
  assert.deepEqual(a.posts,b.posts);
  need(b.posts?.some(p=>p.Writer===From&&p.Block<=previous&&p.Epoch===a.Epoch),'original writer');
  return {fromHeight:previous,toHeight:current,holderChanged:true,epochAdvanced:true,
    positiveComponentsPreserved:true,priorWriterAndPostHeightPreserved:true};
}
export function check(opts){
  const {scope,files,pins,at,gap,states=[]}=opts;
  need(scope==='INVENTED_RECEIPT_EXAMPLE'||scope==='LOCAL_RECEIPT_TRIAL','mode');
  const h=recover(files,pins);
  const handoff=transfer(h,at-1,at);
  const last=h.views.get(h.end);
  need(last,'last point');
  const compared=states.map(([n,x])=>{
    const {walletNonce,...result}=checkStorage(h,n,x);
    return result;
  });
  const loss=rehearse(files,pins,gap,at);
  return {scope,blocks:h.end,receiptRoots:h.end,receipts:h.receipts,reverted:last.reverted,
    names:last.records.size,publications:last.posts,authenticatedProgramPaths:h.roles.length,
    handoff,compared,loss,...flags};
}
export function main(args){
  if(args.length===1&&args[0]==='example'){
    const read=p=>input(fileURLToPath(new URL('example/'+p,import.meta.url)));
    const pins=JSON.parse(read('pins.json'));
    return check({scope:'INVENTED_RECEIPT_EXAMPLE',pins:{...pins,points:[11,12]},
      files:['blocks.ndjson','receipts.ndjson','proofs.ndjson'].map(read),at:12,gap:7,
      states:[[11,read('before.json')],[12,read('after.json')]]});
  }
  const [mode,tip,binding,blocks,batches,proofs,...storage]=args;
  need(mode==='trial'&&(storage.length===0||storage.length===2),'arguments');
  const points=[7,13,17,19,20,25,97,98,99,169,170];
  return check({scope:'LOCAL_RECEIPT_TRIAL',pins:{tip,binding,end:170,points},
    files:[blocks,batches,proofs].map(p=>input(p)),at:20,gap:78,
    states:storage.map((file,i)=>[i?170:97,input(file)])});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
  catch(err){
    const why=String(err?.message);
    const diagnostic=/^missing valid (?:block [0-9]+|receipts [0-9]+|four program paths)$/.test(why);
    console.error('INCOMPLETE. '+(diagnostic?why:'Check the archive, handoff profile and independent pins.'));
    process.exitCode=2;
  }
}
