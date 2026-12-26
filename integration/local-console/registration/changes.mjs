import {formatEther,ZeroAddress} from '/ethers.mjs';

// One live result. Move it with the initiating action, discard on account
// changes, and store only a lookup hint. Rechecking never requests a signature.
const el=(tag,text,style)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(style)node.className=style;
  return node;
};
const amount=n=>formatEther(n).replace(/\.0$/,'');
const fieldNames={credit:'Available',stake:'Staked',direct:'Direct earnings',rewards:'Staking rewards'};
function breakdown(report){
  const {name,role,before,after,change}=report;
  const part=el('section');
  part.dataset.name=name;
  const owner=v=>v.owner===ZeroAddress?'Unregistered':'Epoch '+v.epoch+' · '+v.owner;
  part.append(el('strong','@'+name+' · '+role),el('p',owner(before)+' → '+owner(after),'proof-address'));
  const table=el('table');
  const head=table.createTHead().insertRow();
  for(const label of ['Test CAW','Before','After','Change'])head.append(el('th',label));
  const body=table.createTBody();
  for(const [key,label] of Object.entries(fieldNames)){
    const row=body.insertRow();
    row.dataset.field=key;
    row.append(el('th',label),el('td',amount(before[key])),el('td',amount(after[key])),
      el('td',(change[key]>0n?'+':'')+amount(change[key])));
  }
  part.append(table);
  return part;
}
export function mountChanges(config,getWallet){
  const panel=el('details',undefined,'account-change');
  panel.id='account-change';
  const summary=el('summary');
  summary.setAttribute('aria-live','polite');
  const body=el('div');
  panel.append(summary,body);
  const tools=el('details',undefined,'account-change');
  const username=el('input'),hash=el('input'),button=el('button','Check receipt again','secondary');
  button.id='check-change';
  button.type='button';
  tools.append(el('summary','Check a past account change'));
  for(const [input,label,id] of [[username,'Username','change-name'],[hash,'Transaction hash','change-hash']]){
    const title=el('label',label);
    input.id=id;
    input.autocomplete='off';
    input.spellcheck=false;
    input.autocapitalize='none';
    title.htmlFor=id;
    tools.append(title,input);
  }
  tools.append(button);
  document.getElementById('funded').append(tools);
  const key='caw-proof:'+config.genesis+':'+config.registry;
  let revision=0;
  function clear(){revision++;panel.remove();body.replaceChildren();}
  function status(target,text,state){
    clear();
    panel.dataset.state=state;
    panel.open=state==='failed';
    summary.textContent=text;
    target.after(panel);
    return revision;
  }
  function remember(name,tx){
    username.value=name;
    hash.value=tx;
    try{localStorage.setItem(key,JSON.stringify([name,tx]));}catch{}
  }
  try{
    const [name,tx]=JSON.parse(localStorage.getItem(key));
    username.value=name; hash.value=tx;
  }catch{}
  username.oninput=hash.oninput=clear;
  async function verify(target,txHash,names,expected){
    const version=status(target,'Checking inclusion and both account states…','checking');
    const wallet=getWallet();
    const rpc=(method,params)=>wallet.request({method,params});
    try{
      if(!wallet)throw Error('Connect a test wallet first.');
      if(!/^0x[0-9a-f]{64}$/.test(txHash) || !names.every(n=>/^[a-z0-9]{1,64}$/.test(n)))
        throw Error('Check the name and transaction hash.');
      const rc=await rpc('eth_getTransactionReceipt',[txHash]);
      if(!rc)throw Error('Receipt pending or unavailable. Check again later.');
      if(rc.status==='0x0')throw Error('Transaction reverted.');
      if(version!==revision)return;
      summary.textContent='Mined · checking signed bytes and state proofs…';
      const {reviewTransaction}=await import('/account-proof.js');
      const result=await reviewTransaction({config,rpc,txHash,blockHash:rc.blockHash,names,expected});
      if(version!==revision || wallet!==getWallet())return;
      const {operation,block,hash:blockHash}=result.reports[0];
      body.append(...result.reports.map(breakdown),
        el('p','Earnings are cumulative. Available credit already includes unspent rewards.'),
        el('p','Transaction '+txHash+' · block '+blockHash,'proof-address'),
        el('small','Local chain 1337 · checked against your node’s block. No Sepolia finality or execution replay.'));
      summary.textContent='Verified local change · '+operation+' · block '+block;
      panel.dataset.state='verified';
      remember(names[0],txHash);
    }catch(error){
      if(version!==revision)return;
      status(target,'Account change unverified','failed');
      body.append(el('p',String(error.message).slice(0,180)),el('p','Recheck the saved hash. Checking does not resubmit a transaction.'));
    }
  }
  button.onclick=()=>verify(tools,hash.value.trim().toLowerCase(),[username.value.trim().replace(/^@/,'')]);
  return {verify,clear,submitted(target,name,txHash,notice){
    remember(name,txHash);
    status(target,notice||'Hash returned · delivery unconfirmed until the receipt is checked','pending');
  }};
}
