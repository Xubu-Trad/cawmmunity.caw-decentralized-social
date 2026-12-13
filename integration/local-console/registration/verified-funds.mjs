// Read-only Node adapter for the funded social app. No permission or signing
// decision may use this historical snapshot. The release candidate stays pinned.
import {getAddress,id,keccak256,concat,zeroPadValue,toBeHex} from 'ethers';
import {readFunds} from './funded-actions.mjs';
import {currentTip,proveSlots,word} from '../../../release/sepolia/observer/state.mjs';
import {checkRuntime} from '../../../release/sepolia/observer/deployment.mjs';
import {rpc as publicRead} from '../../../release/sepolia/observer/transport.mjs';

const mapping=(key,base)=>keccak256(concat([word(key),word(base)]));
const node=(level,index)=>mapping(index,mapping(level,9));
const next=k=>word(BigInt(k)+1n);
const mask=(1n<<128n)-1n;
function requireMatch(ok,what) { if(!ok) throw Error('Account proof mismatch: '+what); }

// FundedNames._pending, including carried division remainders. No loop over
// unrelated accounts. The tree height grows only at powers of two.
async function pendingFor(getWords,index,height,stake) {
  if(!stake) return 0n;
  requireMatch(height<=64n && index<(1n<<height),'tree dimensions');
  const leaf=node(0,index);
  const requested=[leaf],path=[];
  for(let level=height;level>0n;level--) {
    const parent=node(level,index>>level);
    const child=index>>(level-1n);
    const left=node(level-1n,child & ~1n);
    requested.push(parent,next(parent),left);
    path.push({parent,child,left});
  }
  const get=await getWords(requested);
  requireMatch((get(leaf)&mask)===stake,'leaf weight');
  let value=0n;
  for(const {parent,child,left} of path) {
    const weight=get(parent)&mask,carry=get(next(parent))&mask;
    const leftWeight=get(left)&mask;
    requireMatch(weight>0n && leftWeight<=weight && carry<weight,'reward branch');
    value+=get(parent)>>128n;
    const quotient=(value*leftWeight+carry)/weight;
    value=child%2n===0n ? quotient : value-quotient;
  }
  return value+(get(leaf)>>128n);
}

// Low-level API for a separately selected header. It does not establish finality.
// Inputs are addresses and full runtime hashes from the reviewed deployment record.
export async function inspectFundsAt(tip,record,name,rpc) {
  requireMatch(record.chainId===11155111 && typeof name==='string' && /^[a-z0-9]+$/.test(name),'network or name');
  const contracts=structuredClone(record.contracts);
  const roles=['TestCaw','CawUsernameRegistration','FundedNames'];
  const [token,registry,ledger]=roles.map(role=>getAddress(contracts[role].address).toLowerCase());
  requireMatch(new Set([token,registry,ledger]).size===3,'deployment');
  const at={blockHash:tip.executionHash,requireCanonical:true};
  const bindings={token:zeroPadValue(token,32),registry:zeroPadValue(registry,32)};
  for(const role of roles) {
    const c=contracts[role];
    checkRuntime(role,await rpc('eth_getCode',[c.address,{...at}]),c,bindings);
  }
  // Bind the token runtime to the same state root as the two accounting contracts.
  await proveSlots(tip,rpc,token,contracts.TestCaw.runtimeKeccak256,[word(0)]);
  const account=BigInt(id(name));
  const ownerKey=mapping(account,2),epochKey=mapping(account,8);
  const reg=await proveSlots(tip,rpc,registry,contracts.CawUsernameRegistration.runtimeKeccak256,[ownerKey,epochKey]);
  requireMatch(reg(ownerKey)>0n && reg(ownerKey)<1n<<160n && reg(epochKey)>0n,'unregistered username');
  const owner=getAddress(toBeHex(reg(ownerKey),20)),epoch=reg(epochKey);
  const words=keys=>proveSlots(tip,rpc,ledger,contracts.FundedNames.runtimeKeccak256,keys);
  const keys=[1,2,3,4,8].map(slot=>mapping(account,slot));
  const get=await words([...keys,word(10)]);
  const [liquid,stake,direct,realized,index]=keys.map(get);
  const pending=await pendingFor(words,index,get(word(10)),stake);
  const result={owner,epoch,credit:liquid+pending,stake,direct,rewards:realized+pending};

  // Pin the existing app reader to this exact block, then compare every field
  // with the independently decoded proof. A dishonest getter can only veto.
  const provider={send(method,args) {
    if(method==='eth_getBlockByNumber' && args[0]==='latest' && args[1]===false)
      return {hash:tip.executionHash,number:toBeHex(tip.executionBlock)};
    requireMatch(method==='eth_call' && args[1].blockHash===at.blockHash && args[1].requireCanonical,'getter block');
    return rpc(method,args);
  }};
  const view=await readFunds({registry,actions:{funded:ledger}},provider,name);
  for(const key of Object.keys(result)) requireMatch(view[key]===result[key],key);
  return Object.freeze(result);
}

export async function readVerifiedFunds({database,root,record,name}) {
  const tip=currentTip(database,root);
  const funds=await inspectFundsAt(tip,record,name,publicRead);
  return {name,funds,block:tip.executionBlock,hash:tip.executionHash,stateRoot:tip.stateRoot,
    finalizedBeaconRoot:tip.finalizedBeaconRoot,trustedRoot:root,signingEnabled:false};
}
