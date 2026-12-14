// Bind the wallet's independent, public sample to the verified descendant.
// A saved result JSON is never a trust input. No wallet, RPC or online switch.
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';
import {verifySource} from './sources.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const address='0x000000000000000000000000000000000000dead';
const options={
  configFile:path('./operators.example.json'),dir:path('./record'),
  configSha256:'2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11',
  sourceSha256:'bc078bbf116f7ceb5d50fa300f5df0015f4d28130546c55455e5895e034f5ac1',
  pin:'97571f9a5d23fd918ee75c5096b39eb7ef908910c0acdc26eb7402ccf6c5af74'
};
const need=x=>{if(!x)throw Error('Invalid proof or checkpoint');};
export async function historicalSample(periods){
  need(typeof periods==='string' && !!periods);
  const auth=await verifySource({...options,periods});
  const bytes=snapshot(path('./record/source.json'),32768);
  need(sha(bytes)===options.sourceSha256);
  const source=decode(bytes);
  const {block:number,hash}=auth.report.descendant;
  need(hash===auth.source.finalized && number===12337597);
  const header={number,hash,now:source.at,maxAgeSeconds:3600,maxFutureSeconds:0};
  const read=({address:who,block,account})=>{
    need(who===address && account.address?.toLowerCase()===address);
    const {stateRoot}=verifySepoliaHeader(block,header);
    inspectEthereumStateProof(account,{stateRoot,address,storageKeys:[]});
    return {scope:'HISTORICAL_SEPOLIA_PUBLIC_SAMPLE',chainId:11155111,number,hash,stateRoot,
      address,wei:String(BigInt(account.balance)),currentBalance:false,publicFundedAccountVerified:false,
      signingEnabled:false,observationSha256:options.pin,result:'PASS_WITHIN_SCOPE'};
  };
  const sample=snapshot(path('./sample-proof.json'),1048576);
  need(sha(sample)==='46001b701072a427d6ef2f80d5aae6f1fc3cf2f3a29ba8f5855cc400178d2e44');
  return {read,report:read(decode(sample))};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    need(process.argv.length===3);
    console.log(JSON.stringify((await historicalSample(process.argv[2])).report,null,2));
  }catch{
    console.error('INCOMPLETE. Check the recorded checkpoint and wallet sample.');
    process.exitCode=1;
  }
}
