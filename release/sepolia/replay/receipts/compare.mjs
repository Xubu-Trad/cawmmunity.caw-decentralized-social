// Each engine exports RLP-encoded values in transaction order and independently
// rebuilds the trie. Compare the actual bytes, not just their two claimed roots.
import {requireCommitments} from './ordered.mjs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cwd,offline} from '../onboard/source.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {accept,execute,sha} from '../diverse/engines.mjs';
import {requestRoot} from '../diverse/request.mjs';

const {keccak256,decodeRlp,encodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const script=fileURLToPath(new URL('./eels.py',import.meta.url));
const check=ok=>{if(!ok)throw Error('Receipt comparison failed');};
const hash=s=>typeof s==='string' && /^0x[0-9a-f]{64}$/.test(s);
const data=s=>typeof s==='string' && /^0x(?:[0-9a-f]{2})*$/.test(s);
const exact=(x,keys)=>check(Object.keys(x).sort().join()===keys);
const opts={timeout:480000,maxBuffer:24*1048576,killSignal:'SIGKILL',stdio:['pipe','pipe','pipe']};

// Only accept the compact UTF-8 JSON produced by the two local executables.
// Re-serialization also rejects duplicate keys and trailing output.
function parse(buf){
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf);
  const value=JSON.parse(text);
  check(JSON.stringify(value)+'\n'===text);
  return value;
}
export function fromGeth(dir,expected){
  check(hash(expected));
  return parse(execFileSync('go',['run','-mod=readonly','../receipts/geth.go',resolve(dir),expected],
    {...opts,cwd,env:offline()}));
}

export function fromEels(input,{python,source},work){
  check(python && source && Buffer.isBuffer(input) && input.length<=16*1048576);
  return parse(execFileSync(resolve(python),['-B','-P',script],{...opts,cwd:work,input,
    env:{LANG:'C',LC_ALL:'C',HOME:work,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(source)}}));
}

function inspect(envelope,tx){
  check(data(envelope) && envelope.length>2);
  const first=parseInt(tx.slice(2,4),16);
  const type=first>=192?0:first;
  check(first>=192 || (type>=1 && type<=4 && envelope.slice(2,4)===tx.slice(2,4)));
  const body=type?'0x'+envelope.slice(4):envelope;
  const fields=decodeRlp(body);
  check(Array.isArray(fields) && fields.length===4 && encodeRlp(fields)===body);
  const [status,gas,bloom,logs]=fields;
  check((status==='0x' || status==='0x01') && data(gas) && gas.length>=4 && gas.length<=18 &&
    !gas.startsWith('0x00') && data(bloom) && bloom.length===514 && Array.isArray(logs));
  for(const log of logs){
    check(Array.isArray(log) && log.length===3 && data(log[0]) && log[0].length===42 &&
      Array.isArray(log[1]) && log[1].length<=4 && log[1].every(hash) && data(log[2]));
  }
  return {type,successful:status==='0x01',cumulative:BigInt(gas),logs:logs.length};
}

export function compare(input,header,geth,eels,rust){
  const root=requestRoot(input);
  check(typeof eels.validationResult==='string' && /^[0-9a-f]{86}$/.test(eels.validationResult) &&
    accept(Buffer.from(eels.validationResult,'hex'),root)===rust.validationResult && rust.requestRoot===root);
  exact(geth,'block,hash,receipts,receiptsRoot');
  exact(eels,'block,cumulativeGas,executionGas,hash,receipts,receiptsRoot,stateGas,validationResult');
  const {transactions}=unpack(input,header).body;
  check(transactions.length>0);
  for(const report of [geth,eels]){
    check(report.block===Number(header.number) && hash(report.hash) && report.hash===header.hash &&
      hash(report.receiptsRoot) && report.receiptsRoot===header.receiptsRoot &&
      Array.isArray(report.receipts) && report.receipts.length===transactions.length);
  }
  let gas=0n,success=0,logs=0;
  const types=[0,0,0,0,0],ordered=[],seen=new Set();
  for(const [i,tx] of transactions.entries()){
    const a=geth.receipts[i],b=eels.receipts[i];
    for(const row of [a,b])exact(row,'receipt,transactionHash');
    const id=keccak256(tx);
    check(!seen.has(id) && a.transactionHash===id && b.transactionHash===id && a.receipt===b.receipt);
    seen.add(id);
    const parsed=inspect(a.receipt,tx);
    check(parsed.cumulative>gas);
    gas=parsed.cumulative;
    types[parsed.type]++;
    logs+=parsed.logs;
    if(parsed.successful)success++;
    ordered.push([id,a.receipt]);
  }
  // Do not accept matching labels as proof of either byte sequence.
  requireCommitments(header,transactions,ordered.map(([,value])=>value));
  // Amsterdam accounts for state and execution gas separately. The header
  // uses the larger total. The receipts accumulate transaction charges.
  const {executionGas,stateGas,cumulativeGas}=eels;
  for(const n of [executionGas,stateGas,cumulativeGas])
    check(typeof n==='string' && /^(0|[1-9][0-9]{0,19})$/.test(n));
  const execution=BigInt(executionGas),state=BigInt(stateGas);
  check((execution>state?execution:state)===BigInt(header.gasUsed) && gas===BigInt(cumulativeGas));
  return {matched:ordered.length,successful:success,reverted:ordered.length-success,logs,
    executionGas,stateGas,cumulativeGas,blockGas:BigInt(header.gasUsed).toString(),
    countsByType:types,orderedSha256:sha(JSON.stringify(ordered)),
    consensusReceiptsVerified:true};
}

export function verifyReceipts({input,header,dir,work,engine}){
  const geth=fromGeth(dir,header.hash);
  const rust=execute(input,{binary:engine.binary,binarySha256:engine.binarySha256});
  const eels=fromEels(input,engine.eels,work);
  const receipts=compare(input,header,geth,eels,rust);
  return {...rust,engines:['Geth','Ethrex','EELS'],receiptEngines:['Geth','EELS'],receipts};
}
