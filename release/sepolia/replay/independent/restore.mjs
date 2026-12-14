// Two reviewed Amsterdam stateless fixtures. The digest pins the transport
// format. Authority comes from the external checkpoint and local replay.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifyFinality} from '../../observer/finality.mjs';
import {snapshot} from './acquire.mjs';
import {decode,verifyLink} from './anchor.mjs';
import {fixtures} from './fixtures.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete stateless input');};
const hex=b=>'0x'+b.toString('hex');
const quantity=(b,i)=>'0x'+b.readBigUInt64LE(i).toString(16);
const mib=1048576;
const sha=b=>createHash('sha256').update(b).digest('hex');

// SSZ offsets are relative to the start of each container or list.
function split(bytes,fixed,fields){
  const offsets=fields.map(i=>bytes.readUInt32LE(i));
  check(offsets[0]===fixed);
  offsets.push(bytes.length);
  return offsets.slice(0,-1).map((from,i)=>{
    check(from<=offsets[i+1] && offsets[i+1]<=bytes.length);
    return bytes.subarray(from,offsets[i+1]);
  });
}
function list(bytes,limit){
  if(!bytes.length)return [];
  const count=bytes.readUInt32LE()/4;
  check(Number.isInteger(count) && count>0 && count<=limit);
  return split(bytes,4*count,Array.from({length:count},(_,i)=>4*i)).map(hex);
}

export function unpack(data,header){
  const height=Number(header.number);
  const pin=fixtures[height];
  check(pin && data.length===pin.bytes && sha(data)===pin.digest && header.hash===pin.hash);
  const entries=Object.values(JSON.parse(data.toString('utf8')));
  check(entries.length===1);
  const [fixture]=entries;
  const meta=fixture._info.metadata.witness_generator;
  check(meta.schemaVersion===3 && meta.network==='sepolia' && meta.blockHash===header.hash &&
    fixture.network==='Amsterdam' && fixture.engineNewPayloads.length===1);
  const input=Buffer.from(fixture.engineNewPayloads[0].statelessInputBytes.slice(2),'hex');
  check(meta.statelessInputSchemaId==='0x1501' && input.readUInt16BE()===0x1501 &&
    input.length===meta.statelessInputByteLength && input.readBigUInt64LE(10)===11155111n);
  const [request,witness]=split(input.subarray(2),16,[0,4]);
  const [payload]=split(request,44,[0,4,40]);
  check(hex(request.subarray(8,40))===header.parentBeaconBlockRoot &&
    quantity(payload,404)===header.number && quantity(payload,428)===header.timestamp &&
    quantity(payload,532)===header.slotNumber && hex(payload.subarray(472,504))===header.hash);
  const [,transactions,withdrawals]=split(payload,540,[436,504,508,528]);
  check(withdrawals.length%44===0 && withdrawals.length<=44*16);
  const body={transactions:list(transactions,4096),withdrawals:[]};
  for(let i=0;i<withdrawals.length;i+=44){
    body.withdrawals.push({index:quantity(withdrawals,i),validatorIndex:quantity(withdrawals,i+8),
      address:hex(withdrawals.subarray(i+16,i+36)),amount:quantity(withdrawals,i+36)});
  }
  const [state,codes,headers]=split(witness,12,[0,4,8]);
  return {body,witness:{state:list(state,65536),codes:list(codes,8192),headers:list(headers,256)}};
}

export async function restore(beacon,execution,linkFile,finalityFile,fixture,destination){
  const link=await verifyLink(beacon,execution,linkFile);
  const finality=snapshot(finalityFile);
  const proof=decode(finality);
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
  const tip=verifyFinality(link.startingRoot,proof,proof.at);
  check(tip.bootstrapSlot===link.slot && tip.finalizedSlot<=link.checkpoint &&
    link.blocks[tip.executionBlock]===tip.executionHash);
  const {body,witness}=unpack(snapshot(fixture,32*mib),proof.execution);
  const dir=mkdtempSync(join(tmpdir(),'caw-restore-'));
  try{
    const save=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
    for(const [key,value] of Object.entries({body,witness,header:proof.execution}))
      save(join(dir,key+'.json'),JSON.stringify(value));
    const go=name=>execFileSync('go',['run','-mod=readonly','../independent/'+name+'.go',dir,tip.executionHash],{
      cwd:fileURLToPath(new URL('../geth/',import.meta.url)),timeout:180000,maxBuffer:mib,
      stdio:['ignore','pipe','pipe'],env:{...process.env,CGO_ENABLED:'0',GOWORK:'off',
        GOFLAGS:'',GOTOOLCHAIN:'local',GOPROXY:'off'}});
    go('restore');
    const result=decode(go('roots'));
    check(result.Block===tip.executionBlock && result.Hash===tip.executionHash &&
      result.Transactions===body.transactions.length && result.StateRoot===tip.stateRoot &&
      result.ReceiptsRoot===proof.execution.receiptsRoot && result.TransactionsRoot===proof.execution.transactionsRoot);
    mkdirSync(destination,{mode:0o700});
    for(const file of ['block.json','receipts.json','witness.json'])
      save(join(destination,file),readFileSync(join(dir,file)));
    save(join(destination,'finality.json'),finality);
    return {scope:link.scope,chainId:link.chainId,checkpoint:link.checkpoint,startingRoot:link.startingRoot,
      block:result.Block,hash:result.Hash,stateRoot:result.StateRoot,receiptsRoot:result.ReceiptsRoot,
      transactionsRoot:result.TransactionsRoot,transactions:result.Transactions,
      successful:result.Successful,reverted:result.Reverted,fixtureSha256:fixtures[result.Block].digest,
      executionReplayed:true,receiptsReconstructed:true,initialTrustEstablished:false,
      operatorIndependenceEstablished:false,publicCawDeploymentVerified:false,signingEnabled:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    check(args.length===6);
    console.log(JSON.stringify(await restore(...args),null,2));
  }catch{
    console.error('INCOMPLETE. Check pins, link, finality, fixture, tools and new destination.');
    process.exitCode=1;
  }
}
