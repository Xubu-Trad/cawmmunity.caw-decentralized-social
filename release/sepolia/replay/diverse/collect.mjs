// Collect only after the operator has separately enrolled a checkpoint.
// Network responses select neither the trust record nor an output path.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {read} from '../../observer/transport.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {source,snapshot} from '../independent/acquire.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {external} from './checkpoint.mjs';

const check=ok=>{if(!ok)throw Error('Missing descendant');};
const now=()=>Math.floor(Date.now()/1000);

export async function collect([mode,dir,fingerprint,consensus,executionOrigin,destination,...rest]){
  check(mode==='--online' && destination && rest.length===0);
  source(consensus);
  source(executionOrigin);
  check(consensus!==executionOrigin);
  const record=await external(dir,fingerprint);
  const {bootstrap}=decode(snapshot(record.file));
  const update=await read(consensus+'/eth/v1/beacon/light_client/finality_update');
  const hash=update.data.finalized_header.execution_block_hash;
  check(typeof hash==='string' && /^0x[0-9a-f]{64}$/.test(hash));
  const rpc=await read(executionOrigin,{jsonrpc:'2.0',id:1,method:'eth_getBlockByHash',params:[hash,false]});
  check(rpc.id===1 && rpc.jsonrpc==='2.0' && rpc.result && !rpc.error);
  const proof={at:now(),update,execution:rpc.result};
  const tip=verifyFinality(record.beacon,{bootstrap,...proof},proof.at);
  const child=record.route[0]+2;
  check(tip.executionBlock>child+1);
  mkdirSync(destination,{mode:0o700});
  const path=join(destination,'link.json');
  // Under the adjacent-slot policy this is the exact child that commits to
  // the selected beacon root. Reject a missed slot or different ancestor.
  execFileSync(process.execPath,[fileURLToPath(new URL('../independent/anchor.mjs',import.meta.url)),
    'collect',tip.finalizedBeaconRoot,tip.executionHash,path,consensus,executionOrigin,
    String(record.checkpoint),String(child),String(child+1)],{
    timeout:165000,maxBuffer:1048576,stdio:['ignore','pipe','pipe']});
  const back=await verifyLink(tip.finalizedBeaconRoot,tip.executionHash,path);
  check(back.startingRoot===record.beacon && back.slot===record.checkpoint);
  writeFileSync(join(destination,'finality.json'),JSON.stringify(proof)+'\n',{flag:'wx',mode:0o600});
  return {slot:tip.finalizedSlot,beacon:tip.finalizedBeaconRoot,participants:tip.participants,
    ancestor:back.startingRoot,historyStillRequired:true,signingEnabled:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    console.log(JSON.stringify(await collect(process.argv.slice(2)),null,2));
  }catch{
    console.error('INCOMPLETE. Require a later finalized update in the same committee period and a new directory.');
    process.exitCode=1;
  }
}
