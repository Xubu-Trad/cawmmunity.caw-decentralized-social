// Offline compiler/decoder for REVIEW ONLY. There is deliberately no
// keystore, provider, signature request, unlock flag or broadcast method.
import {readFileSync} from 'node:fs';
import {eth,chain,address,sha,need} from './roots.mjs';
import {verifyFundedArtifacts,roles} from '../funded-build.mjs';
import {checkRuntime} from '../observer/deployment.mjs';
import {checkPackage} from '../review/package.mjs';
import {record} from './budget.mjs';
const {getAddress,getCreateAddress,Transaction,keccak256,Interface,hexlify,zeroPadValue,concat}=eth;
export const genesis='0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const manifest='f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc';
const template=readFileSync(new URL('../review/contracts.json',import.meta.url));
const inventory=readFileSync(new URL('../review/manifest.json',import.meta.url));
const row=JSON.parse(template);
const checks=()=>{need(sha(template)===record&&sha(inventory)===manifest,'review inputs');checkPackage(inventory);};
const effects=[
  'Create the test token. No distribution, owner grant or public claim in this transaction.',
  'Bind the registry to the new test token. No username is registered.',
  'Bind the empty ledger to that registry and token. No stake, rewards or deposits.',
  'Bind the participant wallet to the ledger, registry, token, deployment domain and ML-DSA public key hash. Nonce starts at zero.'
];
const word=a=>zeroPadValue(a,32).toLowerCase();
const natural=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<=limit;
const positive=(s,n)=>typeof s==='string'&&/^[1-9][0-9]{0,19}$/.test(s)&&BigInt(s)<=n;
const packetHash=packet=>sha(Buffer.from('Community.CAW offline review v1\n'+JSON.stringify(packet)+'\n'));
function build(role,artifact,args,context){
  const contract=row.contracts[role];
  const iface=new Interface(artifact.abi);
  const creation='0x'+artifact.evm.bytecode.object;
  need(keccak256(creation)===contract.creationKeccak256,'creation bytecode');
  const code=Buffer.from(artifact.evm.deployedBytecode.object,'hex');
  const bindings={};
  for(const [name,decl] of Object.entries(contract.immutables)){
    const field=({CAW:'token',paymentToken:'token'})[name]??name;
    const val=context[field];
    need(typeof val==='string'&&/^0x[0-9a-f]{64}$/.test(val),'missing constructor binding');
    bindings[name]=val;
    for(const {start,length} of decl.ranges){
      need(length===32&&start+32<=code.length&&code.subarray(start,start+32).equals(Buffer.alloc(32)),'range');
      Buffer.from(val.slice(2),'hex').copy(code,start);
    }
  }
  const runtime=hexlify(code);
  const runtimeKeccak256=keccak256(runtime);
  checkRuntime(role,runtime,{runtimeKeccak256},context);
  const data=concat([creation,iface.encodeDeploy(args)]);
  const constructor=contract.constructor.inputs.map(({name,type},i)=>({name,type,value:args[i]}));
  return {role,constructor,immutables:bindings,runtimeKeccak256,data,settings:row.profiles[contract.profile]};
}

// The public deployer is for cost projections only. Do not prepare a live
// unsigned transaction for it on a pending branch. Participant controls a
// separate signer. Simulations use a separate chain, even in offline tests.
export function projection(nonce){
  need(natural(nonce,2**32-4),'nonce');
  return Object.fromEntries(roles.slice(0,3).map((r,i)=>[r,getCreateAddress({from:address,nonce:nonce+i})]));
}
export function rehearse(artifacts,r){
  checks();
  verifyFundedArtifacts(artifacts);
  const {deployer,participant,start,actorNonce,limits,fee,tip,publicKey,domain,revision,sourceInventory,at,until}=r;
  need(Object.keys(r).sort().join()===['deployer','participant','start','actorNonce','limits','fee','tip',
    'publicKey','domain','revision','sourceInventory','at','until'].sort().join(),'request fields');
  for(const a of [deployer,participant])need(getAddress(a)===a&&a.toLowerCase()!==address&&a!==eth.ZeroAddress,'test sender only');
  need(deployer!==participant&&natural(start,2**32-4)&&natural(actorNonce,2**32-1),'sender or nonce');
  need(typeof revision==='string'&&/^[0-9a-f]{40}$/.test(revision)&&typeof sourceInventory==='string'&&/^[0-9a-f]{64}$/.test(sourceInventory),'source reference');
  need(natural(at,2**40)&&natural(until,2**40)&&until>at&&until-at<=900,'rehearsal review window');
  need(Array.isArray(limits)&&limits.length===4&&limits.every(n=>natural(n,60000000)&&n>=21000)&&
    positive(fee,100000000000n)&&positive(tip,BigInt(fee)),'gas fields');
  need(typeof publicKey==='string'&&/^0x[0-9a-f]{3904}$/.test(publicKey)&&!/^0x0+$/.test(publicKey)&&
    typeof domain==='string'&&/^0x[0-9a-f]{64}$/.test(domain)&&domain!==eth.ZeroHash,'wallet configuration');
  const create=roles.map((_,i)=>({from:i===3?participant:deployer,nonce:i===3?actorNonce:start+i}));
  const addresses=create.map(x=>getCreateAddress(x));
  need(new Set([...addresses,deployer,participant]).size===6,'address collision');
  const [token,registry,ledger]=addresses;
  const context={token:word(token),registry:word(registry),ledger:word(ledger),
    keyHash:keccak256(publicKey),deploymentDomain:domain};
  const args=[[],[token],[registry],[publicKey,domain,ledger]];
  const steps=roles.map((role,i)=>{
    const compiled=build(role,artifacts[role],args[i],context);
    const tx=Transaction.from({type:2,chainId:31337,nonce:create[i].nonce,to:null,value:0n,
      accessList:[],gasLimit:limits[i],maxFeePerGas:fee,maxPriorityFeePerGas:tip,data:compiled.data});
    return {...compiled,chainId:31337,type:2,from:create[i].from,to:null,kind:'CREATE',valueWei:'0',
      nonce:tx.nonce,gasLimit:String(tx.gasLimit),maxFeePerGas:fee,maxPriorityFeePerGas:tip,
      maximumWei:String(tx.gasLimit*tx.maxFeePerGas),address:addresses[i],effects:effects[i],
      unsigned:tx.unsignedSerialized,signingDigest:tx.unsignedHash};
  });
  const packet={schema:'caw-local-creation-rehearsal/1',revision,sourceInventory,
    scope:'SYNTHETIC_ONLY',chainId:31337,network:'offline fixture',genesis:null,
    futureNetwork:{name:'Ethereum Sepolia',chainId:chain,genesis,enabled:false},
    at,until,manifest,record,compiler:row.compiler,dependencies:row.sourcesSha256,steps,
    approval:'BLOCKED. Compare source, constructor, runtime, role and cost offline. Do not sign or broadcast.',
    approvedWei:'0',broadcastEnabled:false};
  return {packet,digest:packetHash(packet)};
}

// The review digest must come through a separate channel. Rebuild the
// expected packet using local artifacts and locally chosen constraints.
// Never return the signed bytes or echo a parser error that might contain them.
export function compareReturn(artifacts,expected,packet,digest,index,raw,now){
  const clean=rehearse(artifacts,expected);
  need(clean.digest===digest&&packetHash(packet)===digest&&JSON.stringify(clean.packet)===JSON.stringify(packet),'different review');
  need(natural(index,3)&&natural(now,2**40)&&now>=clean.packet.at&&now<=clean.packet.until,'review expired or missing');
  const step=clean.packet.steps[index];
  try{
    need(typeof raw==='string'&&raw.length<120000&&/^0x(?:[0-9a-f]{2})+$/.test(raw),'envelope');
    const tx=Transaction.from(raw);
    need(tx.isSigned()&&tx.type===2&&tx.to===null&&tx.chainId===31337n&&tx.value===0n&&tx.from===step.from&&
      tx.unsignedSerialized===step.unsigned&&tx.unsignedHash===step.signingDigest&&tx.serialized===raw&&
      getCreateAddress(tx)===step.address,'mismatch');
  }catch{throw Error('Returned envelope does not match local review');}
  return {index,result:'PASS_WITHIN_SCOPE',scope:'SYNTHETIC_ONLY',broadcastEnabled:false};
}
