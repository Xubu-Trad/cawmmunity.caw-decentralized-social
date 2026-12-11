import {ml_dsa65} from '@noble/post-quantum/ml-dsa.js';
import {AbiCoder,formatEther,getAddress,getBytes,hexlify,id,keccak256,parseEther} from 'ethers';

const form=document.querySelector('#form'), terms=document.querySelector('#terms');
const sign=document.querySelector('#sign'), seed=document.querySelector('#seed');
const status=document.querySelector('#status'), result=document.querySelector('#result');
const type=id('CommunityCawTransferV3(bytes32 deploymentDomain,uint256 chainId,address custody,address token,uint256 nonce,address recipient,uint256 amount,uint256 deadline)');
let reviewed, revision=0;
function reset() {
  revision++;
  reviewed=undefined;
  sign.disabled=true;
  terms.textContent=result.value=status.textContent='';
}
form.addEventListener('input',reset);
async function readTerms() {
  const fields=new FormData(form);
  const custody=getAddress(fields.get('custody')), recipient=getAddress(fields.get('recipient'));
  const amount=parseEther(fields.get('amount')), deadline=fields.get('deadline');
  if(amount<=0n || !/^\d{1,11}$/.test(deadline)) throw Error('Enter a positive amount and a Unix expiry in seconds.');
  const response=await fetch('/quantum-quote?'+new URLSearchParams({custody,recipient,amount:String(amount),deadline}));
  if(!response.ok) throw Error('Could not read the transfer terms from this deployment.');
  const {domain,token,nonce,chainId,keyHash,digest,blockTime}=await response.json();
  if(chainId!==1337 || BigInt(deadline)<=BigInt(blockTime)) throw Error('Review a future expiry on the disposable chain.');
  const encoded=AbiCoder.defaultAbiCoder().encode(['bytes32','bytes32','uint256','address','address','uint256','address','uint256','uint256'],
    [type,domain,chainId,custody,token,nonce,recipient,amount,deadline]);
  if(keccak256(encoded)!==digest) throw Error('Displayed fields disagree with the contract digest.');
  return {chainId,custody,domain,token,recipient,amount:String(amount),nonce,deadline,keyHash,digest};
}
form.addEventListener('submit',async event=>{
  event.preventDefault(); reset();
  const active=revision;
  try {
    const t=await readTerms();
    if(active!==revision)return;
    terms.textContent=[
      'Recipient: '+t.recipient,'Amount: '+formatEther(t.amount)+' CAW','Chain: '+t.chainId,
      'Custody: '+t.custody,'Deployment domain: '+t.domain,'Token: '+t.token,'Nonce: '+t.nonce,
      'Expiry: '+new Date(Number(t.deadline)*1000).toISOString()+' ('+t.deadline+')','Signing digest: '+t.digest
    ].join('\n');
    reviewed=t; sign.disabled=false;
  } catch(e){if(active===revision)status.textContent=e.message;}
});
sign.addEventListener('click',async ()=>{
  const snapshot=reviewed,active=revision;
  if(!snapshot)return;
  sign.disabled=true; result.value='';
  let bytes,keys;
  try {
    const file=seed.files[0];
    if(file?.size!==32)throw Error('Select the 32-byte seed for this disposable custody wallet.');
    bytes=new Uint8Array(await file.arrayBuffer());
    keys=ml_dsa65.keygen(bytes);
    if(keccak256(keys.publicKey)!==snapshot.keyHash)throw Error('Selected key does not control this custody wallet.');
    const checked=await readTerms();
    if(active!==revision)return;
    if(checked.digest!==snapshot.digest || checked.keyHash!==snapshot.keyHash)throw Error('Transfer terms changed. Review again.');
    const message=getBytes(snapshot.digest);
    const signature=ml_dsa65.sign(message,keys.secretKey);
    if(!ml_dsa65.verify(signature,message,keys.publicKey))throw Error('Signature verification failed.');
    result.value=JSON.stringify({...snapshot,publicKey:hexlify(keys.publicKey),signature:hexlify(signature)});
    status.textContent='Signature verified. Copy the signed transfer for your disposable relayer.';
  } catch(e){if(active===revision){reset();status.textContent=e.message;}}
  finally {bytes?.fill(0);keys?.secretKey.fill(0);seed.value='';}
});
