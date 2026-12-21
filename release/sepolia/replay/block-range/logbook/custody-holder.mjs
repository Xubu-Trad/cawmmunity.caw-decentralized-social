// A single holder's local reader. A and B can store different formats.
// After recording, require the exact held card before every response. This
// is not an attestation about when or where that card was kept.
import {pathToFileURL} from 'node:url';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {heldInputs} from './custody-intake.mjs';
import {main as run} from './custody-round.mjs';
import {inventory} from './custody-inventory.mjs';

export async function main(args){
  const [op,side,kind,mode,id,fingerprint,root,...rest]=args;
  const sizes=new Map([['offer',0],['confirm',2],['record',4],['reopen',5],
    ['answer',6],['check',7],['restore',7],['read-name',7]]);
  need((side==='a'||side==='b')&&sizes.get(op)===rest.length,'command or role');
  const {tip,binding,inputs,source}=await heldInputs(kind,mode,id,fingerprint,root);
  const params=[side,id,kind,tip,binding,...inputs];
  const tail=['--',...source];
  if(op==='offer'||op==='confirm')return run([op,...params,...rest,...tail]);
  const card=rest.shift(),pin=op==='record'?'-':rest.shift();
  const receipt=await inventory([op==='record'?op:'reopen',card,pin,root,...params,...rest.slice(0,3),...tail]);
  if(op==='record'||op==='reopen')return receipt;
  need(receipt.matchesEarlierCard&&receipt.checkedPriorAgreement,'earlier evidence');
  return run([op,...params,...rest,...tail]);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the independent reference, retained records, private card and peer response.');
    process.exitCode=2;
  });
}
