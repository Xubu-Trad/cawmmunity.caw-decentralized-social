// Read-only browser entry. No activation from a query string, an imported
// record, the provider or a remote relay. Use a verified execution hash.
import {formatEther} from 'ethers';
import {connectWallet,requireOk,isHash} from './wallet.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const el=id=>document.getElementById(id);
const providers=[];
let wallet,selected,version=0;
function reset(){
  version++;selected=undefined;
  el('balance').textContent='Disconnected';
  el('address').textContent=el('proof').textContent='';
  el('accountState').textContent='Wallet selection changed. Connect to continue.';
  el('checkProof').disabled=el('disconnect').hidden=true;
  el('connect').hidden=el('switch').hidden=false;
}
function add(provider,label){
  if(!provider || providers.includes(provider) || providers.length>=16)return;
  providers.push(provider);
  el('provider').add(new Option(String(label).slice(0,64),String(providers.length-1)));
  el('walletLabel').hidden=providers.length<2;
}
function active(){
  if(!wallet)wallet=connectWallet(providers[Number(el('provider').value)],reset);
  return wallet;
}
function disconnect(){
  wallet?.close();wallet=undefined;
  el('accountState').textContent='Disconnected from this page.';
}
el('provider').onchange=el('disconnect').onclick=disconnect;
window.addEventListener('eip6963:announceProvider',event=>add(event.detail?.provider,event.detail?.info?.name||'Wallet'));
window.dispatchEvent(new Event('eip6963:requestProvider'));
add(window.ethereum,'Browser wallet');
async function run(fn){
  for(const name of ['connect','switch','provider'])el(name).disabled=true;
  try{await fn();}
  catch(error){
    if(error.code===4001)el('accountState').textContent='Wallet request declined.';
    else el('accountState').textContent=providers.length?'Check your wallet and select Ethereum Sepolia, then reconnect.':'Open this page in a browser with an Ethereum wallet.';
  }finally{for(const name of ['connect','switch','provider'])el(name).disabled=false;}
}
el('connect').onclick=()=>run(async()=>{
  const ticket=await active().connect();
  selected=ticket;
  el('balance').textContent=formatEther(ticket.balance)+' Sepolia ETH';
  el('address').textContent=ticket.account;
  el('accountState').textContent='Wallet-reported balance · read only';
  el('checkProof').disabled=el('disconnect').hidden=false;
  el('connect').hidden=el('switch').hidden=true;
});
el('switch').onclick=()=>run(async()=>{
  await active().switchNetwork();
  el('accountState').textContent='Sepolia selected. Connect when ready.';
});
el('trusted').oninput=()=>{version++;el('proof').textContent='';};
el('checkProof').onclick=async()=>{
  const input=el('trusted').value.trim().toLowerCase(),v=++version;
  const ticket=selected,client=wallet;
  const proof=el('proof');
  proof.textContent='Checking block and account…';
  try{
    requireOk(isHash(input),'Execution hash required.');
    await client.check(ticket);
    const block=await client.rpc('eth_getBlockByHash',[input,false]);
    const {number,stateRoot}=verifySepoliaHeader(block,{hash:input,now:Math.floor(Date.now()/1000),maxAgeSeconds:7200});
    const address=ticket.account.toLowerCase();
    const response=await client.rpc('eth_getProof',[address,[],{blockHash:input,requireCanonical:true}]);
    const account=inspectEthereumStateProof(response,{stateRoot,address,storageKeys:[]});
    await client.check(ticket);
    if(version===v)proof.textContent=formatEther(BigInt(account.balance))+' Sepolia ETH at block '+number+
      '. Account proof matches your supplied block hash. Finality depends on your source.';
  }catch{
    if(version===v)proof.textContent='Unverified. Check the block hash, age and wallet support for historical proofs.';
  }
};
