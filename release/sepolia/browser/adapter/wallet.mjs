// The provider is selected by the caller. This module never reads a key,
// requests a signature on connect, or adds a network supplied by a website.
import {getAddress,formatEther,parseEther,Interface,toQuantity} from 'ethers';

export const chain='0xaa36a7';
export function requireOk(value,reason){if(!value)throw Error(reason);}
const token=new Interface(['function claim()','function transfer(address,uint256) returns(bool)']);
export const isHash=x=>typeof x==='string' && /^0x[0-9a-f]{64}$/.test(x);
const quantity=x=>{
  requireOk(typeof x==='string' && /^0x(0|[1-9a-f][0-9a-f]{0,63})$/.test(x),'Invalid RPC quantity');
  return BigInt(x);
};

export function connectWallet(provider,onReset=()=>{}){
  requireOk(provider && ['request','on','removeListener'].every(k=>typeof provider[k]==='function'),
    'Open this page in a wallet browser with an Ethereum provider.');
  let revision=0,session,closed=false;
  const rpc=(method,params=[])=>provider.request({method,params});
  const reset=()=>{revision++;session=null;onReset();};
  const events=['accountsChanged','chainChanged','disconnect'];
  for(const key of events)provider.on(key,reset);
  const network=async()=>requireOk(await rpc('eth_chainId')===chain,'Select Ethereum Sepolia in your wallet.');
  async function check(ticket){
    requireOk(!closed && ticket && session===ticket,'Reconnect the selected wallet.');
    const accounts=await rpc('eth_accounts');
    await network();
    requireOk(session===ticket && Array.isArray(accounts) && getAddress(accounts[0])===ticket.account,
      'Wallet selection changed. Reconnect.');
  }
  async function connect(){
    requireOk(!closed,'Disconnected wallet');
    reset();
    await network();
    const accounts=await rpc('eth_requestAccounts');
    requireOk(Array.isArray(accounts) && accounts.length,'No selected wallet.');
    const current=++revision,account=getAddress(accounts[0]);
    const balance=quantity(await rpc('eth_getBalance',[account,'latest']));
    const selected=await rpc('eth_accounts');
    await network();
    requireOk(!closed && current===revision && getAddress(selected[0])===account,'Selection changed.');
    session=Object.freeze({account,balance,revision:current});
    return session;
  }
  return Object.freeze({connect,check,rpc,
    async switchNetwork(){
      requireOk(!closed,'Disconnected wallet');
      reset();
      await rpc('wallet_switchEthereumChain',[{chainId:chain}]);
      await network();
    },
    close(){closed=true;for(const key of events)provider.removeListener(key,reset);reset();}
  });
}

// Typed calls only. A grant can only be sent to this deployment's bound
// custody wallet. A self-submission is constructed by the signed intent codec.
export function grantCall(record,op,amount){
  const to=getAddress(record.contracts.TestCaw.address);
  if(op==='claim')return {to,value:'0x0',data:token.encodeFunctionData('claim'),
    label:'Claim 2 trillion test tCAW once for this address'};
  requireOk(op==='fund' && typeof amount==='string' && /^[0-9]{1,13}(\.[0-9]{1,18})?$/.test(amount),
    'Enter a positive test amount.');
  const recipient=getAddress(record.contracts.FundedWallet.address),n=parseEther(amount);
  requireOk(n>0n && n<=parseEther('2000000000000'),'Amount outside test grant.');
  return {to,value:'0x0',data:token.encodeFunctionData('transfer',[recipient,n]),
    label:'Send '+formatEther(n)+' tCAW to funded wallet '+recipient};
}

export async function quoteGas(wallet,ticket,call){
  await wallet.check(ticket);
  const tx={from:ticket.account,to:getAddress(call.to),data:call.data,value:'0x0',chainId:chain};
  const estimate=quantity(await wallet.rpc('eth_estimateGas',[tx]));
  const price=quantity(await wallet.rpc('eth_gasPrice'));
  const gas=(estimate*12n+9n)/10n;
  requireOk(estimate>0n && gas<=16777216n && price>0n,'Gas quote outside trial bounds');
  requireOk(quantity(await wallet.rpc('eth_getBalance',[ticket.account,'latest']))>=gas*price,
    'Insufficient Sepolia ETH for the quoted gas.');
  await wallet.check(ticket);
  return Object.freeze({tx:Object.freeze({...tx,gas:toQuantity(gas),gasPrice:toQuantity(price)}),
    label:'You pay gas · up to '+formatEther(gas*price)+' Sepolia ETH at this quote'});
}
