// Disposable test entry. This mock provider and public test seed are never
// compiled into the read-only Sepolia preview.
import {ml_dsa65} from '../../../../integration/local-console/registration/node_modules/@noble/post-quantum/ml-dsa.js';
import {formatEther,getBytes,hexlify,keccak256,parseEther} from 'ethers';
import {connectWallet,requireOk} from './wallet.mjs';
import {dispatch} from './dispatch.mjs';
import {localReceipt} from './receipts.mjs';

const el=id=>document.getElementById(id);
const visible=(id,show)=>{el(id).hidden=!show;};
const amount=n=>formatEther(n).replace(/\.0$/,'');
const pause=t=>new Promise(r=>setTimeout(r,t));
const set=(id,s)=>{el(id).textContent=s;};
const note=(text,error=false)=>{set('notice',text);el('notice').dataset.error=String(error);};
const rpc=async({method,params})=>{
  const response=await fetch('/rpc',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({method,params}),credentials:'omit'});
  const reply=await response.json();
  if(reply.error)throw Error('Wallet could not simulate or read this action. Check your balance and ownership.');
  return reply.result;
};
const provider={request:rpc,on(){},removeListener(){}};
async function sign(digest,keyHash){
  const keys=ml_dsa65.keygen(new Uint8Array(32).fill(17));
  try{
    requireOk(keccak256(keys.publicKey)===keyHash,'Test signer mismatch.');
    const message=getBytes(digest),signature=ml_dsa65.sign(message,keys.secretKey);
    requireOk(ml_dsa65.verify(signature,message,keys.publicKey),'Invalid test signature.');
    return {signature:hexlify(signature),publicKey:hexlify(keys.publicKey)};
  }finally{keys.secretKey.fill(0);}
}
async function boot(){
  requireOk(location.hostname==='127.0.0.1','Loopback only');
  const {record,relayA,relayB}=await fetch('/fixture').then(r=>r.json());
  const relays=(await fetch('/relays').then(r=>r.json())).map((origin,i)=>({origin,from:[relayA,relayB][i]}));
  const key='rehearsal:'+record.deploymentDomain;
  let client,ticket,saved,gasReady=false;
  const wallet=connectWallet(provider,()=>{client?.clear();client=null;});
  const fields=['op','name','amount','body','target','recipient'];
  const route=()=>el('route').value;
  const busy=value=>{
    for(const n of document.querySelectorAll('button,select,input,textarea'))n.disabled=value;
  };
  function stages(){
    const state=client?.state()||'idle';
    const signed=state==='signed',direct=state==='direct',relay=route()!=='self';
    visible('reviewPanel',!['submitted','idle'].includes(state));
    visible('routes',signed || state==='reviewed');
    visible('sign',state==='reviewed');
    visible('submit',direct || (signed && (relay || gasReady)));
    visible('estimate',signed && !relay && !gasReady);
    visible('recover',state==='unknown');
    set('routeHint',relay?'Sponsor '+relays[Number(route())].from+' pays the network gas. Only the signed action is sent to '+relays[Number(route())].origin+'.':
      'You submit the same signed action from the connected wallet. Review gas separately before sending.');
    set('submit',direct || !relay?'Send from my wallet':'Submit to selected relay');
    for(const id of fields)el(id).disabled=!['idle','submitted'].includes(state);
    el('review').disabled=el('op').disabled;
  }
  function fieldSetup(){
    const op=el('op').value;
    const has=(list)=>list.includes(op);
    el('name').parentNode.hidden=has(['claim','fund']);
    el('amount').parentNode.hidden=!has(['fund','deposit','withdraw','stake','unstake']);
    el('body').parentNode.hidden=op!=='publish';
    el('recipient').parentNode.hidden=op!=='move';
    el('target').parentNode.hidden=!has(['follow','like','recaw']);
    set('targetLabel',op==='follow'?'Username to follow':'Original post ID');
  }
  function draft(){
    const op=el('op').value;
    const fee={publish:'5000',like:'2000',recaw:'4000',follow:'30000'}[op];
    const value=el('amount').value;
    const amount=op==='fund'?value:fee?String(parseEther(fee)):
      ['deposit','withdraw','stake','unstake'].includes(op)?String(parseEther(value)):'';
    return {op,name:el('name').value,amount,body:el('body').value,target:el('target').value,recipient:el('recipient').value};
  }
  function bind(id,callback){
    el(id).onclick=async()=>{
      busy(true);
      note('Checking…');
      try{await callback();}
      catch(error){
        if(client?.state()==='wallet-pending'){
          note('The wallet did not return a transaction hash. Check its activity before doing anything else.',true);
          return;
        }
        const unresolved=client?.state()==='unknown';
        note(unresolved?'Response missing. Check relay status before any new submission.':
          error instanceof TypeError?'Route unavailable. Choose another gas payer or try again.':String(error.message).slice(0,200),true);
      }finally{busy(false);stages();}
    };
  }
  async function verify(receipt){
    visible('result',true);
    el('reports').replaceChildren();
    set('hash',receipt.hash);
    set('outcome','Awaiting receipt');
    let result;
    for(let attempt=0;attempt<40 && !result;attempt++){
      if(attempt)await pause(400);
      result=await localReceipt({rpc:wallet.rpc,record,saved:receipt});
    }
    requireOk(result,'Receipt unavailable. Recheck this hash without resending.');
    await wallet.check(ticket);
    set('outcome','Verified locally · block '+result.block);
    const latest=await wallet.rpc('eth_getBalance',[ticket.account,'latest']);
    await wallet.check(ticket);
    set('balance',amount(BigInt(latest))+' local ETH');
    for(const r of result.reports){
      const article=document.createElement('article');
      article.dataset.name=r.name;
      const title=document.createElement('b');
      title.textContent='@'+r.name+' · '+r.operation+' · '+r.role;
      article.append(title);
      for(const [field,label] of Object.entries({owner:'Owner',epoch:'Epoch',credit:'Available',stake:'Staked',direct:'Direct earnings',rewards:'Staking rewards'})){
        const line=document.createElement('div');
        line.dataset.field=field;
        const display=x=>field==='owner'||field==='epoch'?String(x):amount(x);
        line.textContent=label+' · '+display(r.before[field])+' → '+display(r.after[field]);
        article.append(line);
      }
      el('reports').append(article);
    }
    note('Signed transaction and receipt checked on local Anvil. No public finality.');
    el('result').scrollIntoView({block:'nearest'});
  }
  async function submitted(receipt){
    saved=receipt;
    client.clear();
    try{sessionStorage.setItem(key,JSON.stringify(saved));}catch{}
    note('Submitted. Checking signed bytes, receipt and account changes…');
    await verify(saved);
  }
  visible('proofPanel',false);visible('switch',false);
  set('badge','Local rehearsal');
  set('scope','Test a funded username with your choice of gas payer. This private rehearsal uses disposable accounts and test tokens.');
  set('accountHint','Local Anvil · test chain 11155111. Only the simulated wallet is connected.');
  el('route').add(new Option('Relay A · sponsored','0'));
  el('route').add(new Option('Relay B · sponsored','1'));
  el('route').add(new Option('My wallet · I pay gas','self'));
  el('route').onchange=()=>{gasReady=false;set('gas','');stages();};
  el('op').onchange=fieldSetup;
  fieldSetup();
  bind('connect',async()=>{
    ticket=await wallet.connect();
    set('address',ticket.account);set('balance',amount(ticket.balance)+' local ETH');
    client=dispatch({record,wallet,ticket,sign,relays});
    visible('connect',false);visible('disconnect',true);visible('action',true);
    note('');
    const last=sessionStorage.getItem(key);
    if(last){
      saved=JSON.parse(last);
      set('hash',saved.hash);set('outcome','Saved hash · recheck required');visible('result',true);
    }
  });
  bind('disconnect',()=>{wallet.close();location.reload();});
  bind('review',async()=>{
    note('Checking four contract runtimes, bindings and terms…');
    const {summary,digest}=await client.review(draft());
    gasReady=false;
    visible('result',false);
    set('summary',summary.join('\n'));set('digest',digest||'');set('gas','');note('');
    requestAnimationFrame(()=>el('reviewPanel').scrollIntoView({block:'nearest'}));
  });
  bind('cancel',()=>{client.clear();note('Cleared locally. A delivered authorization remains valid until used or expired.');});
  bind('sign',async()=>{
    await client.authorize();
    note('Signed on this device. No submission yet.');
  });
  bind('estimate',async()=>{
    set('gas',await client.selfQuote());gasReady=true;note('Confirm the network cost before sending.');
  });
  bind('submit',async()=>{
    const relay=client.state()==='signed' && route()!=='self';
    await submitted(await (relay?client.sendToRelay(Number(route())):client.sendDirect()));
  });
  bind('recover',async()=>submitted(await client.recover()));
  bind('recheck',async()=>verify(saved));
  el('connect').dataset.ready='true';
}
boot().catch(()=>note('Could not load the disposable rehearsal.',true));
