// Fixed historical transport exercise. No deployment address, local trial,
// user name, profile query or application endpoint enters this control.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../../reference/ethereum-state-proof.mjs';
import {read} from '../../../../observer/transport.mjs';
import {verifySepoliaHeader} from '../../../../observer/headers.mjs';
import {input} from '../../state/state.mjs';
import {need} from '../../state/trie.mjs';
import {inventory} from '../acquire.mjs';
import {inspectAmsterdam} from '../receipts.mjs';

export const endpoints=Object.freeze({
  publicnode:'https://ethereum-sepolia-rpc.publicnode.com',
  tenderly:'https://sepolia.gateway.tenderly.co'
});
export const pin=Object.freeze({height:12352904,timestamp:1797469140,
  hash:'0x76c98f78e23e1eb798c0cc2880065d21c1f0032d3d172a10948564f5415fffec',
  stateRoot:'0x9e88bb437dfe24d280e4bab78716323fe4aa8c46eb55cd119129cfda62555b63'});
const sample='0x'+pin.height.toString(16);
const json=x=>JSON.stringify(x)+'\n';
const parse=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b));
const sources=Object.keys(endpoints);
const slot=n=>'0x'+n.toString(16).padStart(64,'0');
const specs=[
  ['blocks','0x0000f90827f1c53a10cb7a02335b175320002935','0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d',
    [slot(12351160%8191)],['0x8db50587378a846ef4a6f188effcfafe888ea11f3d766de2414dcb62fdb6c0fa']],
  ['roots','0x000f3df6d732807ef1319fb7b8bb8522d0beac02','0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c',
    [slot(1797446124%8191),slot(1797446124%8191+8191)],['0x6b22d9ec','0x30395358e65adee0602402cce05fe23a2341112a0a3c7eed4bf356d59ba82fe0']]
];
export const head=h=>{
  const check=verifySepoliaHeader(h,{number:pin.height,hash:pin.hash,now:pin.timestamp,maxFutureSeconds:0,maxAgeSeconds:0});
  need(check.profile==='amsterdam-23'&&check.stateRoot===pin.stateRoot,'header');
  return h;
};
export function receiptReport(header,receipts,engine){
  const parsed=inspectAmsterdam(header,receipts,pin);
  const failed=parsed.filter(x=>!x.ok).length;
  const events=parsed.reduce((n,r)=>n+r.logs.length,0);
  const last=Number(receipts.at(-1).cumulativeGasUsed);
  const answer=[header.receiptsRoot,parsed.length,failed,events,Number(header.gasUsed),last];
  const second=execFileSync(resolve(engine),[],{env:{},input:json({header,receipts}),
    stdio:['pipe','pipe','pipe'],timeout:30000,maxBuffer:512,killSignal:'SIGKILL'});
  need(second.toString()===answer.join(' ')+'\n','reader disagreement');
  return {root:header.receiptsRoot,receipts:parsed.length,reverted:failed,events,
    types:[...new Set(parsed.map(x=>Number(x.type)))].sort(),blockGas:Number(header.gasUsed),receiptGas:last};
}
export function savedState(){
  const raw=input(fileURLToPath(new URL('../../../corroborate/reference-restart/fresh/window.json',import.meta.url)));
  need(createHash('sha256').update(raw).digest('hex')==='916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f','window digest');
  const {sources:retained}=parse(raw);
  need(retained.map(x=>x.provider).join(',')==='publicnode,panda','retained inventory');
  for(const source of retained){
    for(const [key,address,code,storageKeys,values] of specs){
      const v=inspectEthereumStateProof(source[key],{stateRoot:pin.stateRoot,address,storageKeys});
      need(v.accountExists&&v.proofVerified&&v.codeHash===code&&
        JSON.stringify(v.storage.map(x=>x.value))===JSON.stringify(values),'history path');
    }
  }
  return {point:pin.height,previouslyRetainedSystemProofs:4,previouslyRetainedStorageChecks:6,
    profileProofsUsed:0,freshSystemProofsClaimed:false};
}
const plan={chain:['eth_chainId',[]],header:['eth_getBlockByNumber',[sample,false]],receipts:['eth_getBlockReceipts',[sample]]};
function response(obj){
  need(obj.id===1&&obj.jsonrpc==='2.0'&&Object.keys(obj).length===3&&obj.result!=null,'RPC result');
  return obj.result;
}
export async function fetchPublic(dir){
  mkdirSync(dir,{mode:0o700});
  for(const [name,url] of Object.entries(endpoints)){
    for(const [key,[method,params]] of Object.entries(plan)){
      const obj=await read(url,{jsonrpc:'2.0',id:1,method,params});
      const value=response(obj);
      if(key==='chain')need(value==='0xaa36a7','chain');
      if(key==='header')head(value);
      writeFileSync(join(dir,name+'-'+key+'.json'),json(obj),{flag:'wx',mode:0o600});
    }
  }
}
export async function verifyPublic(dir,engine){
  const each=sources.map(name=>{
    const get=key=>response(parse(input(join(dir,name+'-'+key+'.json'))));
    need(get('chain')==='0xaa36a7','chain');
    const header=head(get('header')),receipts=get('receipts');
    return {header,receipts,report:receiptReport(header,receipts,engine)};
  });
  const [a,b]=each;
  need(json(a.report)===json(b.report),'provider disagreement');
  // Reuse the trial's candidate selection. Neither half is sufficient on
  // its own. The wrong batch below is a local alteration for this test.
  const partial=(header,receipts)=>async method=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber'&&header)return header;
    if(method==='eth_getBlockReceipts'&&receipts)return receipts;
    throw Error('withheld');
  };
  for(const [first,last] of [[a,b],[b,a]]){
    const copy=structuredClone(first.receipts);
    copy[128].type=copy[128].type==='0x2'?'0x0':'0x2';
    const {choose,metrics}=await inventory([partial(first.header,copy),partial(null,last.receipts)]);
    const block=await choose('header',pin.height,...plan.header,head);
    const item=await choose('receipts',pin.height,...plan.receipts,x=>{
      inspectAmsterdam(block,x,pin);return x;
    });
    need(item===last.receipts&&metrics[0].receipts.invalid===1&&metrics[1].receipts.used===1,'replacement');
  }
  return {scope:'UNRELATED_PUBLIC_RECEIPTS',...pin,...a.report,providers:sources,
    readers:['JavaScript','Geth'],crossSourceRepairs:2,retention:savedState(),
    executionChecked:false,transactionAssociation:false,independentCustody:false,
    initialTrustEstablished:false,liveFinality:false,fundedCAW:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,dir,engine,...extra]=process.argv.slice(2);
    need(['online','offline'].includes(mode)&&!extra.length&&dir&&engine,'arguments');
    if(mode==='online')await fetchPublic(dir);
    console.log(JSON.stringify(await verifyPublic(dir,engine),null,2));
  }catch{
    console.error('INCOMPLETE. Check the selected public archive responses, pinned state files and Geth build.');
    process.exitCode=2;
  }
}
