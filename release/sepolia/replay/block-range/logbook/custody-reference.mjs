// Reference channel for a new bounded local exercise. No wallet, identities,
// receipts or names. The human witness and the independent channel are external.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {input,privateResult} from '../state/state.mjs';
import {need,trialHeaders} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {bindingOf,unpack,programs} from './recover.mjs';
import {checkRequest,reader} from './acquire.mjs';
import {emptyRoot} from './receipts.mjs';
import {file} from './private-files.mjs';
import {retained} from './retain.mjs';

const parse=raw=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw));
const hex=n=>'0x'+n.toString(16);
const valid=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&s!=='0'.repeat(64);

function header(block,n){
  const row=ordinary(block);
  need(block.number===hex(n)&&row[16]===emptyRoot,'wrong height or withdrawals');
  return row;
}
function checked(end,roles,blocks,proofs){
  need(blocks.length===end&&proofs.length===4,'exact evidence');
  const tip=blocks.at(-1).hash,binding=bindingOf(roles);
  checkRequest({end,tip,binding,roles});
  const chain=blocks.map((b,i)=>header(b,i+1));
  trialHeaders(chain,end,tip);
  // Authentication under the last state root is essential. A reported
  // address or an asserted code hash on its own has no weight.
  const addresses=programs(proofs,chain.at(-1)[3],binding);
  need(roles.every(([a],i)=>addresses[i]===a),'different program order');
  return {end,tip,binding};
}

function records(paths,end,roles){
  need(paths.length===2,'two bounded input files');
  const buffers=paths.map(input);
  const count=buffers.reduce((n,x)=>n+x.toString('utf8').split(/\r?\n/).filter(Boolean).length,0);
  const {blocks,batches,proofs}=unpack(buffers,end);
  need(count===end+4&&blocks.size===end&&!batches.size&&proofs.length===4,'headers and paths only');
  return checked(end,roles,Array.from({length:end},(_,i)=>{
    const rows=blocks.get(i+1);
    need(rows?.length===1,'missing or duplicate header');
    return rows[0];
  }),proofs);
}

// Only an explicitly selected loopback source can be contacted. An ordinary
// retained directory can also satisfy these reads with no network at all.
export async function sample(rpc,end,roles){
  need((end===12||end===170)&&typeof rpc==='function','local profiles only');
  const network=async()=>need(await rpc('eth_chainId',[])==='0xaa36a7','local trial network');
  let size=0;
  async function block(n){
    const b=await rpc('eth_getBlockByNumber',[hex(n),false]);
    size+=Buffer.byteLength(JSON.stringify(b));
    need(size<=8*1024*1024,'header budget');
    return b;
  }
  await network();
  const last=await block(end);
  header(last,end);
  checkRequest({end,roles,tip:last.hash,binding:bindingOf(roles)});
  const blocks=[];
  for(let n=1;n<end;n++)blocks.push(await block(n));
  blocks.push(last);
  const proofs=[];
  for(const [address] of roles)proofs.push(await rpc('eth_getProof',[address,[],hex(end)]));
  const again=await block(end);
  header(again,end);
  need(again.hash===last.hash,'moving history');
  await network();
  return checked(end,roles,blocks,proofs);
}

export async function main(args){
  const [action,kind,round,rolesFile,expected,source,...paths]=args;
  const makeReference=action==='reference';
  need(valid(round)&&(kind==='example'||kind==='trial'),'round or mode');
  need(makeReference?expected==='-':action==='match'&&valid(expected)&&expected!==round,'independent fingerprint');
  const end=kind==='example'?12:170;
  const roles=parse(input(rolesFile));
  let result;
  if(source==='records'){
    result=records(paths,end,roles);
  }else if(source==='held'){
    need(paths.length===1&&paths[0],'retained path');
    const path=paths[0],tip=parse(file(join(path,'header-'+end+'.json'))).hash;
    const rpc=retained(path,{end,tip,roles,binding:bindingOf(roles)});
    result=await sample(rpc,end,roles);
    need(result.tip===tip,'store changed');
  }else{
    const [port]=paths;
    need(source==='--local'&&paths.length===1&&/^[1-9][0-9]{3,4}$/.test(port)&&
      +port>=1024&&+port<=65535,'one explicit loopback port');
    result=await sample(reader('http://127.0.0.1:'+port),end,roles);
  }
  const {tip,binding}=result;
  need(round!==binding&&round!==tip.slice(2),'separate reference round');
  const fingerprint=createHash('sha256').update(JSON.stringify([
    'caw/pre-cutoff-reference/1',kind,round,end,tip,binding
  ])).digest('hex');
  need(makeReference||fingerprint===expected,'outside reference disagrees');
  return {scope:kind==='example'?'INVENTED_REFERENCE':'LOCAL_TRIAL_REFERENCE',
    end,headers:end,programProofs:4,matchedOutsideValue:!makeReference,
    ...(makeReference?{fingerprint}:{privateOutput:true,tip,binding}),
    transactionHistoryChecked:false,roleSemanticsProved:false,
    authenticatedChannelProved:false,independentCustody:false,
    outageObserved:false,timeProved:false,publicFinality:false,signingEnabled:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the local header chain, four programs, exercise and reference.');
    process.exitCode=2;
  });
}
