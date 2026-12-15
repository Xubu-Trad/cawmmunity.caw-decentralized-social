// Shared account reader. The caller selects the chain and authenticates
// the header, never the wallet or a balance JSON file.
import {getAddress,keccak256,concat,id,zeroPadValue} from 'ethers';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {inspectFundsAt} from '../../../../integration/local-console/registration/verified-funds.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {checkRuntime} from '../../observer/deployment.mjs';
import {readAt} from '../adapter/pins.mjs';
import {isHash,chain,requireOk as need} from '../adapter/wallet.mjs';

export async function nativeAt(tip,rpc,account){
  const address=getAddress(account).toLowerCase(),stateRoot=tip.stateRoot;
  const proof=await rpc('eth_getProof',[address,[],{blockHash:tip.executionHash,requireCanonical:true}]);
  const result=inspectEthereumStateProof(proof,{stateRoot,address,storageKeys:[]});
  return BigInt(result.balance);
}

export async function readAccount({record,tip,rpc,address,name}){
  need(record?.chainId===11155111 && await rpc('eth_chainId',[])===chain &&
    isHash(tip.executionHash) && isHash(tip.stateRoot) && isHash(record.keyHash) &&
    isHash(record.deploymentDomain),'Missing account anchor');
  const at={blockHash:tip.executionHash,requireCanonical:true};
  const c=record.contracts, token=c.TestCaw, wallet=c.FundedWallet, ledger=c.FundedNames;
  const ids=[token,c.CawUsernameRegistration,ledger,wallet].map(x=>getAddress(x.address));
  need(new Set(ids).size===4,'Wrong account contracts');
  const [asset,registry,pool]=ids.map(x=>zeroPadValue(x,32));
  const bindings={token:asset,registry,ledger:pool,keyHash:record.keyHash,deploymentDomain:record.deploymentDomain};
  for(const key of ['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'])
    checkRuntime(key,await rpc('eth_getCode',[c[key].address,at]),c[key],bindings);
  const slots=(contract,keys)=>proveSlots(tip,rpc,contract.address.toLowerCase(),contract.runtimeKeccak256,keys);
  const nonce=await slots(wallet,[word(0)]);
  // Pinned TestCaw inherits OZ ERC20, _balances is at slot zero.
  const owners=[getAddress(address),getAddress(wallet.address)];
  const keys=owners.map(a=>keccak256(concat([word(a),word(0)])));
  const tokenRead=await slots(token,keys);
  for(const [i,owner] of owners.entries()){
    const [getter]=await readAt(rpc,at,token.address,'balanceOf',owner);
    need(tokenRead(keys[i])===getter,'Token storage and getter disagree');
  }
  const eth=await nativeAt(tip,rpc,address);
  const row={tip,eth,wallet:wallet.address,nonce:nonce(word(0)),person:tokenRead(keys[0]),custody:tokenRead(keys[1])};
  if(name){
    need(/^[a-z0-9]{1,64}$/.test(name),'Invalid name');
    const funds=await inspectFundsAt(tip,record,name,rpc);
    const liquid=keccak256(concat([id(name),word(1)]));
    const credits=await slots(ledger,[liquid]);
    const pending=funds.credit-credits(liquid);
    need(pending>=0n && pending<=funds.rewards,'Unsettled reward mismatch');
    row.name=name;
    row.funds={...funds,pending,owned:funds.owner===wallet.address};
  }
  const b=await rpc('eth_getBlockByNumber',['0x'+tip.executionBlock.toString(16),false]);
  need(b?.hash===tip.executionHash && await rpc('eth_chainId',[])===chain,'Chain changed during read');
  return row;
}
