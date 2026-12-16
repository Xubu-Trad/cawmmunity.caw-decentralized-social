// Browser entry for the two reading sites. No provider discovery, account
// permissions, transaction methods or calls to an explorer. Public bytes only.
import {sealUI} from '../pilot/seal.mjs';
import {panel} from '../pilot/panel.mjs';
import {bind} from './ui.mjs';
import {getAddress} from 'ethers';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const $=id=>document.getElementById(id);
const view=panel(bind,false);
const word=(node,id)=>bind(node,'globe.offline'+id);
const add=(tag,id)=>word(document.createElement(tag),id);
const heading=$('accountPanel').querySelector('h2');
word(heading,'Header');
word($('scope'),'Scope');
$('scope').hidden=false;
document.querySelector('.grid').hidden=false;
word($('accountHint'),'Help');
word($('proofPanel').lastElementChild,'Guide');
const account=document.createElement('input');
account.id='account';account.maxLength=42;account.dir='ltr';account.placeholder='0x…';
account.autocomplete='off';account.spellcheck=false;account.autocapitalize='none';
const address=add('label','Address');address.htmlFor=account.id;
const file=document.createElement('input');
file.id='proofFile';file.type='file';file.accept='.json,application/json';
const source=add('label','Source');source.htmlFor=file.id;
const format=document.createElement('details');
const example=document.createElement('code');
example.dir='ltr';example.translate=false;
example.textContent='{"chainId":"0xaa36a7", "block":eth_getBlockByHash(…,false).result, "proof":eth_getProof(…,[],…).result} · 1 MiB';
format.append(add('summary','Format'),example);
const clear=add('button','Clear');
clear.type='button';clear.className='plain';
$('accountPanel').replaceChildren(heading,address,account,source,file,format,$('accountHint'),clear);
$('trusted').dir='ltr';
const now=()=>Math.floor(Date.now()/1000);
const ok=value=>{if(!value)throw Error('Proof not checked');};
// A snapshot is valid only while the block is strictly under two hours old.
// The shared panel refreshes its age periodically. Here we also clear at the
// exact boundary and recheck on return from a sleeping or background tab.
const maximumAge=7200;
let version=0,expiry=null,timer;
function forgetExpiry(){
  clearTimeout(timer);
  expiry=null;
}
function checkExpiry(){
  if(!expiry)return;
  clearTimeout(timer);
  const time=Date.now();
  if(time<expiry.start || time>=expiry.end){
    forgetExpiry();
    view.clear('stale');
    view.label($('proof'),'stale');
    return;
  }
  timer=setTimeout(checkExpiry,expiry.end-time);
}
for(const type of ['focus','pageshow'])addEventListener(type,checkExpiry);
for(const type of ['visibilitychange','caw:language'])document.addEventListener(type,checkExpiry);
const invalidate=()=>{
  ++version;forgetExpiry();view.clear();$('checkProof').disabled=false;
  const proof=$('proof');
  delete proof.dataset.msg;delete proof.dataset.values;proof.replaceChildren();
};
const seal=sealUI(view,invalidate);
$('beacon').dir='ltr';
clear.onclick=()=>{
  invalidate();seal.clear();file.value='';account.value='';$('trusted').value='';
  if($('signedHead').checked)$('signedHead').click();
  $('seal').open=false;account.focus();
};
for(const field of [account,file,$('trusted')]){
  field.addEventListener('input',invalidate);
  if(field===file)field.addEventListener('change',invalidate);
}
addEventListener('pagehide',()=>{clear.click();});
invalidate();
$('checkProof').onclick=async()=>{
  const request=++version;
  forgetExpiry();
  const proof=$('proof');
  view.clear('waiting');view.label(proof,'waiting');
  $('checkProof').disabled=true;
  try{
    const a=account.value.trim();
    ok(/^0x[\da-fA-F]{40}$/.test(a));
    const address=getAddress(a).toLowerCase();
    const f=file.files[0];
    ok(f?.size>0 && f.size<=1048576);
    const sealed=await seal.read(now());
    const input=sealed?.hash??$('trusted').value.trim().toLowerCase();
    ok(/^0x[\da-f]{64}$/.test(input));
    const bytes=await f.arrayBuffer();
    ok(version===request && file.files[0]===f && account.value.trim()===a);
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    ok(Object.keys(raw).sort().join(',')==='block,chainId,proof' && raw.chainId==='0xaa36a7');
    const {number,stateRoot,timestamp}=verifySepoliaHeader(raw.block,{hash:input,now:now(),maxAgeSeconds:maximumAge});
    const valid=inspectEthereumStateProof(raw.proof,{stateRoot,address,storageKeys:[]});
    // A seal can shorten this window. Its own last valid second is inclusive.
    const end=sealed?Math.min(timestamp+maximumAge,sealed.expires+1):timestamp+maximumAge;
    const checked=now();
    ok(timestamp<=checked && checked<end);
    ok(!sealed||(sealed.stateRoot===stateRoot && sealed.number===number));
    view.publish({tip:{executionBlock:number,executionHash:input,executionTime:timestamp},
      eth:BigInt(valid.balance),sealed});
    const entry=$('entry-address');
    delete entry.dataset.msg;delete entry.dataset.values;entry.dir='ltr';entry.translate=false;entry.textContent=a;
    if(sealed)bind(proof,'balance.sealed',{count:sealed.count,slot:sealed.slot});
    else word(proof,'Matched');
    expiry={start:timestamp*1000,end:end*1000};
    checkExpiry();
  }catch{
    if(request!==version)return;
    view.clear('unverified');word(proof,'Rejected');
  }finally{if(request===version)$('checkProof').disabled=false;}
};
