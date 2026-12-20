// Full bodies and receipts from interchangeable archives. All live roots are
// obtained in process from the verified pair. Progress JSON is never a pin.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {publicReader} from '../../pilot/funding.mjs';
import {inspectAmsterdam} from '../block-range/logbook/receipts.mjs';
import {bridge,inputs} from './bridge.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const providers=['publicnode','tenderly'];
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const privateWrite=(file,data)=>writeFileSync(file,data,{flag:'wx',mode:0o600,flush:true});
const q=n=>'0x'+n.toString(16);
const sec=()=>Math.floor(Date.now()/1000);

function candidate(result,now){
  const {latest,scope}=result;
  assert(result.paired&&result.network===11155111&&result.checkpoints===7&&
    latest.readersAgree&&latest.proofs===4&&latest.scope===scope,'paired evidence required');
  const time=1655733600+12*latest.slot;
  const age=now-time;
  assert(age>=0&&((scope==='RECENT_RELATIVE_TO_CALLER_ROOT'&&age<=3600)||
    scope==='HISTORICAL_ONLY'),'expired during body verification');
  return {height:latest.height,hash:latest.header,timestamp:time-12,stateRoot:latest.stateRoot};
}

// Build only the checked-in Go reader. No executable or source path comes
// from a provider or response directory. A reviewer specifies the expected
// digest of their reviewed build outside the evidence before it can run.
export function withEngine(digest,check){
  assert(hex(digest),'an outside executable pin is required');
  const here=mkdtempDisposableSync(join(tmpdir(),'caw-receipt-check-'));
  try{
    const cwd=fileURLToPath(new URL('../geth/',import.meta.url));
    const engine=join(here.path,'reader');
    execFileSync('go',['build','-buildvcs=false','-mod=readonly','-trimpath',
      '-o',engine,'../independent/roots.go'],{cwd,timeout:180000,maxBuffer:65536,
      killSignal:'SIGKILL',stdio:['ignore','pipe','pipe'],env:{...process.env,GOFLAGS:'',
        GOWORK:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local',GOPROXY:'off',GOSUMDB:'off'}});
    assert.equal(sha(snapshot(engine,64<<20)),digest,'different local verifier');
    return check((hash,body,receipts)=>{
      const temp=mkdtempDisposableSync(join(here.path,'snapshot-'));
      try{
        privateWrite(join(temp.path,'block.json'),body);
        privateWrite(join(temp.path,'receipts.json'),receipts);
        return decode(execFileSync(engine,[temp.path,hash],{cwd:temp.path,timeout:60000,
          env:{},killSignal:'SIGKILL',maxBuffer:8192,stdio:['ignore','pipe','pipe']}));
      }finally{temp.remove()}
    });
  }finally{here.remove()}
}

export function checkParts(pin,body,receipts,other){
  // Decode from the exact bounded bytes passed to the other implementation.
  assert(Buffer.isBuffer(body)&&Buffer.isBuffer(receipts)&&
    body.length<=(1<<20)&&receipts.length<=(1<<20),'record limit');
  const block=decode(body),rows=decode(receipts);
  assert(block.hash===pin.hash&&block.number===q(pin.height)&&block.timestamp===q(pin.timestamp)&&
    block.stateRoot===pin.stateRoot&&Array.isArray(block.transactions)&&
    Array.isArray(rows)&&rows.length>0&&rows.length<=512&&
    rows.length===block.transactions.length,'header and count');
  const parsed=inspectAmsterdam(block,rows,pin);
  const hashes=new Set();
  for(let i=0;i<rows.length;i++){
    const tx=block.transactions[i],rc=rows[i];
    assert(tx&&/^0x[0-9a-f]{64}$/.test(tx.hash)&&tx.hash===rc.transactionHash&&
      [tx,rc].every(x=>x.blockNumber===q(pin.height)&&x.blockHash===pin.hash&&x.transactionIndex===q(i))&&
      tx.type===rc.type&&!hashes.has(tx.hash),'position and transaction association');
    hashes.add(tx.hash);
  }
  const verified=other(pin.hash,body,receipts);
  const failed=parsed.filter(r=>!r.ok).length;
  assert(verified.Hash===pin.hash&&verified.Block===pin.height&&verified.ParentHash===block.parentHash&&
    verified.StateRoot===pin.stateRoot&&verified.TransactionsRoot===block.transactionsRoot&&
    verified.ReceiptsRoot===block.receiptsRoot&&verified.Transactions===rows.length&&
    verified.Reverted===failed&&verified.Successful===rows.length-failed&&
    verified.BlockGasUsed===Number(block.gasUsed)&&
    verified.ReceiptCumulativeGas===Number(rows.at(-1).cumulativeGasUsed)&&
    verified.RequiresExternalFinality===true&&verified.ExecutionReplayed===false&&
    verified.AccountVerified===false&&verified.SigningEnabled===false,'execution reader disagreement');
  return {block:pin.height,hash:pin.hash,stateRoot:pin.stateRoot,transactionRoot:block.transactionsRoot,
    receiptRoot:block.receiptsRoot,transactionCount:rows.length,successful:rows.length-failed,reverted:failed,
    logs:parsed.reduce((n,r)=>n+r.logs.length,0),blockGasUsed:verified.BlockGasUsed,
    receiptCumulativeGas:verified.ReceiptCumulativeGas};
}

export async function retain(dir,pin){
  mkdirSync(dir,{mode:0o700});
  for(const provider of providers){
    const target=join(dir,provider);
    mkdirSync(target,{mode:0o700});
    const rpc=publicReader(provider);
    assert.equal(await rpc('eth_chainId',[]),'0xaa36a7','unexpected network');
    const body=await rpc('eth_getBlockByHash',[pin.hash,true]);
    assert.equal(body.hash,pin.hash,'block');
    privateWrite(join(target,'block.json'),pack(body));
    const matches=await rpc('eth_getBlockReceipts',[pin.hash]);
    assert(Array.isArray(matches),'receipt array');
    privateWrite(join(target,'receipts.json'),pack(matches));
  }
}

// A single cross-pair may be all that survives on two different disks.
// The four-way exercise requires *all* direct and crossed combinations.
export function checkCopies(pin,dirs,all,engine){
  assert.equal(dirs.length,2);
  const parts=all?providers.map(p=>join(dirs[0],p)):dirs;
  const read=(p,k)=>snapshot(join(p,k+'.json'));
  const bodies=(all?parts:[parts[0]]).map(p=>read(p,'block'));
  const receipts=(all?parts:[parts[1]]).map(p=>read(p,'receipts'));
  let summary=null,count=0;
  for(const block of bodies)for(const batch of receipts){
    const result=checkParts(pin,block,batch,engine);
    if(summary)assert.deepEqual(result,summary,'different results across archives');
    else summary=result;
    count++;
  }
  return {...summary,combinations:count,bodyDigests:bodies.map(sha),receiptDigests:receipts.map(sha)};
}

export async function settled(argv){
  const [operation,digest,...args]=argv;
  assert(['--fetch','--both','--join'].includes(operation)&&hex(digest),'operation and verifier');
  const a=args.shift(),b=operation==='--join'?args.shift():a;
  assert(a&&b&&['verify','current'].includes(args[0]),'separate body and checkpoint arguments');
  const options=inputs(args);
  assert(!options.online,'existing checkpoint chain required');
  const result=await bridge(args);
  const point=candidate(result,sec());
  if(operation==='--fetch')await retain(a,point);
  const receipt=withEngine(digest,engine=>checkCopies(point,[a,b],operation!=='--join',engine));
  candidate(result,sec());
  return {schema:'caw/sepolia/receipt-continuity/1',network:11155111,scope:result.scope,
    checkpointSlot:result.latest.slot,checkpointFingerprint:result.latest.checkpoint,
    windowFingerprint:result.latest.proofSha256,operatorVerifier:digest,receipt,
    ...(result.rotationInventory?{rotationInventory:result.rotationInventory,
      checkedCommittees:result.checkedCommittees}:{}),
    receiptsCheckedByTwoImplementations:true,transactionAssociationCheckedByGeth:true,
    executionReplayed:false,fundedAccountVerified:false,independentCustody:false,
    initialTrustEstablished:false,signingEnabled:false,publicTransactions:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  settled(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the external pins, local build, source coverage and body pairing.');
    process.exitCode=1;
  });
}
