// Independent historical cross-check. The embedded checkpoint is from the
// separate, version-locked Geth module. Never treat it as a fresh trust input.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {read} from '../../observer/transport.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {source,snapshot} from '../independent/acquire.mjs';
import {offline} from './source.mjs';

export const anchor='0x48a89c9ea7ba19de2931797974cf8722344ab231c0edada278b108ef74125478';
const first=1102;
const check=ok=>{if(!ok)throw Error('Incomplete historical continuity');};
const path=name=>fileURLToPath(new URL(name,import.meta.url));

async function evidence(dir,network,period,update){
  const write=(name,value)=>writeFileSync(join(dir,name),JSON.stringify(value),{flag:'wx',mode:0o600});
  const take=async(name,request)=>{
    if(network)write(name,await read(network+'/eth/v1/beacon/light_client/'+request));
    return decode(snapshot(join(dir,name)));
  };
  const initial=await take('base.json','bootstrap/'+anchor);
  const rows=[initial.data];
  check(initial.version==='fulu' && initial.data.header.beacon.slot==='9032384');
  for(let p=first;p<period;p+=10){
    const count=Math.min(10,period-p);
    const batch=await take(p+'.json','updates?start_period='+p+'&count='+count);
    check(Array.isArray(batch) && batch.length===count);
    for(const step of batch){
      check(step.data.next_sync_committee && step.data.finalized_header);
      rows.push(step.data);
    }
  }
  check(!update.data.next_sync_committee && !update.data.next_sync_committee_branch);
  rows.push(update.data);
  return rows.map(x=>JSON.stringify(x)+'\n').join('');
}

export async function history(dir,finality,linkFile,network){
  const {update}=decode(snapshot(finality));
  const period=Math.floor(Number(update.data.signature_slot)/8192);
  check(update.version==='gloas' && Number.isSafeInteger(period) && period>first && period<=first+400);
  if(network!==undefined){
    source(network);
    mkdirSync(dir,{mode:0o700});
  }
  const input=await evidence(dir,network,period,update);
  const result=decode(execFileSync('go',['run','-mod=readonly','main.go'],{
    cwd:path('chain/'),env:offline(),timeout:480000,input,maxBuffer:1048576,stdio:['pipe','pipe','pipe']
  }));
  check(result.Source===anchor && result.Rotations===period-first && result.MinParticipants>=342 &&
    result.SignatureSlot===Number(update.data.signature_slot) && result.Slot===Number(update.data.finalized_header.beacon.slot));
  // The Go verifier authenticates the finalized beacon root. Prove the
  // execution branch and both historical targets under exactly that root.
  const execution=update.data.finalized_header.execution_block_hash;
  const link=await verifyLink(result.Beacon,execution,linkFile);
  check(result.Slot===link.checkpoint);
  return {...result,execution,startingRoot:link.startingRoot,targets:link.blocks,
    scope:'HISTORICAL_CONTINUITY',initialTrustEstablished:false,signingEnabled:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,dir,finality,link,origin,...extra]=process.argv.slice(2);
    check(!extra.length && (mode==='verify' && origin===undefined || mode==='--online' && origin));
    console.log(JSON.stringify(await history(dir,finality,link,origin),null,2));
  }catch{
    console.error('INCOMPLETE. Check pinned modules, bootstrap, committee updates, finality and history link.');
    process.exitCode=1;
  }
}
