// Read only. No wallet, user-supplied URLs, signing or broadcast.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {verifyFinality} from '../observer/finality.mjs';
import {openStore} from '../observer/checkpoint-store.mjs';

const clock=()=>Math.floor(Date.now()/1000);
const isHash=v=>typeof v==='string' && /^0x[0-9a-f]{64}$/.test(v);
function read(file) {
  if(statSync(file).size>1048576) throw Error('Oversize finality proof');
  return parseBoundedJson(readFileSync(file,'utf8'));
}
function example() {
  const p=read(new URL('../observer/previous-period.json',import.meta.url));
  const r=read(new URL('../observer/rotation.json',import.meta.url));
  return {bootstrap:p.bootstrap,transitions:[p.transition,...r.transitions],
    ...read(new URL('sepolia-tip.json',import.meta.url))};
}
function snapshot(file,root) {
  const store=openStore(file,root,clock());
  let db;
  try {
    if(!store.tip) throw Error('Observer has no finalized tip');
    db=new DatabaseSync(file,{readOnly:true});
    db.exec('PRAGMA trusted_schema=OFF');
    const rows=db.prepare('SELECT body FROM evidence ORDER BY id LIMIT 5').all()
      .map(row=>parseBoundedJson(row.body));
    const [anchor,tip,...transitions]=rows;
    if(tip.revision!==store.generation || tip.execution.hash!==store.tip.executionHash)
      throw Error('Checkpoint changed during export, retry');
    return {bootstrap:anchor.bootstrap,transitions,at:tip.at,update:tip.update,execution:tip.execution};
  } finally { db?.close(); store.close(); }
}

async function fetchResult(endpoint,method,params,mib) {
  const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method,params,id:1})});
  if(!response.ok) throw Error(method+' HTTP '+response.status);
  const chunks=[];
  let length=0;
  for await (const bytes of response.body) {
    length+=bytes.byteLength;
    if(length>mib*1048576) throw Error(method+' response too large');
    chunks.push(bytes);
  }
  const rpc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if(rpc.id!==1 || rpc.jsonrpc!=='2.0' || 'error' in rpc || !rpc.result)
    throw Error(method+' unavailable, RPC '+(rpc.error?.code??'invalid response'));
  return rpc.result;
}
async function capture(dir,proof,tip) {
  mkdirSync(dir,{mode:0o700});
  const save=(name,value)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(value),{mode:0o600,flag:'wx'});
  const node='https://ethereum-sepolia-rpc.publicnode.com';
  save('block',await fetchResult(node,'eth_getBlockByHash',[tip.executionHash,true],12));
  save('receipts',await fetchResult(node,'eth_getBlockReceipts',[tip.executionHash],20));
  // Number-based witness lookup is only a hint. Check its parent against the
  // exact authenticated header and derive the state locally from hashed nodes.
  save('witness',await fetchResult('https://rpc.sepolia.ethpandaops.io','debug_executionWitness',
    ['0x'+tip.executionBlock.toString(16)],64));
  save('finality',proof);
}
async function main([mode,path,root,...args]) {
  const live=mode==='live', file=live?args.shift():undefined;
  if(!['live','verify','example'].includes(mode) || !path || !isHash(root) || (live&&!file) ||
    args.length>1 || (args.length&&!isHash(args[0])))
    throw Error('Usage: replay-finalized.mjs live|example|verify DIRECTORY TRUSTED_ROOT [DB for live] [TX_HASH]');
  const dir=resolve(path);
  const proof=live?snapshot(file,root):mode==='example'?example():read(join(dir,'finality.json'));
  if(!Number.isSafeInteger(proof.at) || proof.at>clock()) throw Error('Invalid observation time');
  const tip=verifyFinality(root,proof,live?clock():proof.at);
  if(mode!=='verify') await capture(dir,proof,tip);
  const env={...process.env,CGO_ENABLED:'0',GOWORK:'off',GOTOOLCHAIN:'local'};
  if(mode==='verify') env.GOPROXY='off';
  const result=JSON.parse(execFileSync('go',['run','-mod=readonly','.',dir,tip.executionHash,...args],{
    cwd:fileURLToPath(new URL('./geth/',import.meta.url)),env,timeout:180000,maxBuffer:20*1048576,
    stdio:['ignore','pipe','inherit'],encoding:'utf8'}));
  if(result.Block!==tip.executionBlock || result.Hash!==tip.executionHash || result.StateRoot!==tip.stateRoot ||
    result.TransactionsRoot!==proof.execution.transactionsRoot || result.ReceiptsRoot!==proof.execution.receiptsRoot ||
    result.Transactions!==result.Successful+result.Reverted || result.Selected?.transactionHash!==args[0])
    throw Error('Replay result does not match the authenticated checkpoint or requested transaction');
  if(live) verifyFinality(root,proof,clock());
  const {RequiresExternalFinality,...execution}=result;
  console.log(JSON.stringify({chainId:11155111,mode,historical:!live,observedAt:proof.at,
    trustedRoot:root,initialTrustEstablished:false,finalizedSlot:tip.finalizedSlot,
    participants:tip.participants,committeeSize:tip.committeeSize,lightClientFinalityRelativeToRoot:true,
    executionReplayed:true,allReceiptsVerified:true,execution,publicCawDeploymentVerified:false,
    deploymentEnabled:false},null,2));
}
main(process.argv.slice(2)).catch(error=>{console.error(error.message.slice(0,400));process.exitCode=1;});
