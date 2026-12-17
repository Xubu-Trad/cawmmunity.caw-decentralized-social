// One selected name, one committed block and two independent ways to read it.
// No remote calls, balance deltas, database reconciliation or submission.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {input,privateResult,selection} from '../state/state.mjs';
import {data,need,tuple} from '../state/trie.mjs';
import {fromProofs,fromTrialProofs} from '../state/account.mjs';
import {flags,recover,selected} from './recover.mjs';

const VERSION='caw/local-position/1';
const fields=['tokenId','owner','Epoch','Credit','Stake','Direct','Rewards','Pending'];
const poolFields=['totalCredit','totalStaked','escrow'];
const blockAt=(history,n)=>n===history.end?history.tip:history.headers[n][0];
const seconds=(history,n)=>BigInt(history.headers[n-1][11]).toString();
export function headerFrames(history,point){
  const rows=history.headers.slice(point-1);
  // Bound individual pieces separately, like the ordinary archive reader.
  const packets=[];
  for(let i=0;i<rows.length;i+=256)
    packets.push(Buffer.from(rows.slice(i,i+256).map(row=>JSON.stringify(['header',row])+'\n').join('')));
  return packets;
}

// Only for continuity of a local display. A cursor cannot supply the current
// height, tip, program, author, money amounts, posts or execution evidence.
function position(history,point,token,prior){
  if(prior===null)return {state:'FIRST_VIEW',after:null,clearPrevious:true};
  need(tuple(prior,5)&&prior[0]===VERSION&&prior[1]===history.binding&&prior[2]===token,'scope');
  const [,,,height,block]=prior;
  data(block,32);
  need(Number.isSafeInteger(height)&&height>=5&&height<=4096,'cursor height');
  if(height>point||blockAt(history,height)!==block)
    return {state:'REBUILD',after:null,clearPrevious:true};
  return {state:height===point?'UNCHANGED':'ADVANCED',after:height,clearPrevious:false};
}

function combine(history,proofFiles,options,prior,reader){
  const {point,name,binding,roles}=options;
  const {account,pool,walletTokens,head,transfers,receiptsThroughPoint,failedThroughPoint}=selected(history,point,name);
  const checked=reader(headerFrames(history,point),roles,proofFiles,options);
  need(checked.status==='INCOMPLETE_HISTORY'&&checked.point===point&&head===blockAt(history,point),'height');
  // A selected path proves no publication. The body and the writer below come
  // exclusively from committed, ordered receipts in the checked program.
  need(fields.every(k=>checked.account[k]===account[k])&&walletTokens===checked.walletTokens&&
    poolFields.every(k=>checked.pool[k]===pool[k]),'unaligned state and receipts');
  const token=account.tokenId,change=position(history,point,token,prior);
  const cursor=[VERSION,binding,token,point,head];
  const activity=[];
  let income=0n,newIncoming=0;
  for(const event of history.events){
    if(event.height>point)break;
    if(event.recipient!==token&&event.actor!==token)continue;
    const incoming=event.recipient===token;
    need(event.blockHash===blockAt(history,event.height),'activity block');
    if(incoming){
      income+=BigInt(event.direct);
      if(change.after!==null&&event.height>change.after)newIncoming++;
    }
    activity.push({...event,blockTime:seconds(history,event.height),direction:incoming?'received':'sent'});
  }
  need(String(income)===account.Direct,'receipt totals');
  const ownership=transfers.map(t=>({...t,kind:BigInt(t.From)===0n?'registration':'handoff',
    blockHash:blockAt(history,t.Block),blockTime:seconds(history,t.Block)}));
  return {
    scope:'LOCAL_RECEIPTS_WITH_SELECTED_PATHS',point,end:history.end,block:head,
    blockTime:seconds(history,point),programBinding:binding,receiptsThroughPoint,failedThroughPoint,
    account,pool,walletTokens,ownership,activity,
    position:{...change,cursor,newIncoming:change.after===null?null:newIncoming},
    proof:{source:checked.source,checkedSlots:checked.checkedSlots,holdingsMatch:true,
      storageAlone:checked.status,storageProvedPosts:false,allNamesCompared:false,
      walletNonceFromStorage:checked.walletNonce,walletNonceCompared:false,
      retainedZeroRecords:checked.trialZeroRecords??0},
    wallTimeUsed:false,writeEnabled:false,...flags
  };
}

function run(files,proofFiles,pins,prior,reader){
  need(Array.isArray(proofFiles)&&proofFiles.length>0&&proofFiles.length<=32,'proof inputs');
  const {point,end,tip,binding}=pins;
  const history=recover(files,{end,tip,binding,points:[point],includeActivity:true,includePrograms:true});
  // The externally held binding fixes the program order. A reader can
  // derive that exact ordered file from the four verified terminal proofs.
  // Still validate any explicitly supplied list.
  const roles=pins.roles===undefined?history.pairs:pins.roles;
  return combine(history,proofFiles,{...pins,roles},prior,reader);
}
export function reconcile(files,proofFiles,pins,prior=null){
  return run(files,proofFiles,pins,prior,fromProofs);
}
// This separate entry point is only for local trials that retained zero cells.
export function reconcileTrial(files,proofFiles,pins,prior=null){
  return run(files,proofFiles,pins,prior,fromTrialProofs);
}

function readBatch(paths,budget){
  return paths.map(file=>{
    const body=input(file);
    budget-=body.length;
    need(budget>=0,'size');
    return body;
  });
}
function small(file){
  const body=input(file);
  need(body.length<=2048,'small file');
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(body));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,p,n,tip,binding,roles,positionFile,...paths]=process.argv.slice(2);
    const join=paths.indexOf('--');
    need(['proofs','trial-paths'].includes(mode)&&[p,n].every(x=>/^[1-9][0-9]{0,3}$/.test(x))&&
      join>0&&join<=64&&join===paths.lastIndexOf('--')&&paths.length>join+1&&paths.length<=join+33,'arguments');
    const pins={point:Number(p),end:Number(n),tip,binding,roles:roles==='-'?undefined:small(roles),name:selection()};
    const old=positionFile==='-'?null:small(positionFile);
    if(positionFile!=='-')need(Array.isArray(old),'cursor');
    const read=mode==='proofs'?reconcile:reconcileTrial;
    privateResult(read(readBatch(paths.slice(0,join),32*1024*1024),
      readBatch(paths.slice(join+1),16*1024*1024),pins,old));
  }catch{
    console.error('INCOMPLETE. Check the selected block, archive, storage paths, local cursor and independent pins.');
    process.exitCode=2;
  }
}
