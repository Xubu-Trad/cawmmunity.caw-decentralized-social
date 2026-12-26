// A single holder's local reader. A and B can store different formats.
// After recording, require the exact held card before every response. This
// is not an attestation about when or where that card was kept.
import {pathToFileURL} from 'node:url';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {heldInputs} from './custody-intake.mjs';
import {main as run} from './custody-round.mjs';
import {arrival,outcome} from './custody-visit.mjs';
import {inventory} from './custody-inventory.mjs';

export async function main(args){
  const [op,side,kind,mode,id,fingerprint,root,...rest]=args;
  if(side==='solo'){
    const backing=op==='backup-pin';
    need(backing?rest.length===0:rest.length===1&&['restore-alone','select-alone'].includes(op),
      'standalone input');
    const local=await heldInputs(kind,mode,id,fingerprint,root);
    if(backing)return {privateOutput:true,offlineOnly:true,backupPin:local.backupPin,
      independentCustody:false,publicFinality:false};
    need(rest[0]===local.backupPin,'separate earlier copy');
    return local.standalone(op==='select-alone'?selection():undefined);
  }
  const sizes=new Map([['offer',0],['confirm',2],['record',4],['reopen',5],
    ['attend',6],['report',8],['answer',6],['check',7],['restore',7],['read-name',7]]);
  need((side==='a'||side==='b')&&sizes.get(op)===rest.length,'command or role');
  const {tip,binding,inputs,source,standalone}=await heldInputs(kind,mode,id,fingerprint,root);
  const params=[side,id,kind,tip,binding,...inputs];
  const tail=['--',...source];
  if(op==='offer'||op==='confirm')return run([op,...params,...rest,...tail]);
  const card=rest.shift(),pin=op==='record'?'-':rest.shift();
  const receipt=await inventory([op==='record'?op:'reopen',card,pin,root,...params,...rest.slice(0,3),...tail]);
  if(op==='record'||op==='reopen')return receipt;
  need(receipt.matchesEarlierCard&&receipt.checkedPriorAgreement,'earlier evidence');
  if(op==='attend'||op==='report'){
    const pair=rest.slice(0,3);
    const [revision,challenge,peer]=rest.slice(3);
    const ready=arrival(revision,[side,kind,mode,id,fingerprint],pin,pair,receipt);
    if(op==='attend')return ready;
    const responses=[...params,...pair,challenge];
    const {response}=await run(['answer',...responses,...tail]);
    const checked=await run(['restore',...responses,peer,...tail]);
    return outcome(ready,challenge,response,peer,checked,standalone());
  }
  return run([op,...params,...rest,...tail]);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the independent reference, retained records, private card and peer response.');
    process.exitCode=2;
  });
}
