import {BrowserProvider,Contract,Interface,formatEther,getAddress,id,ZeroAddress} from '/ethers.mjs';
import {copy,typedName,localeFor,splitText,reviewLines,reactionReview,explainError} from './payment-terms.mjs';
import {minedReceipt} from '/mined-receipt.mjs';
import {message, preferredLanguage, labelPortal} from './portal-messages.mjs';
const $ = key => document.getElementById(key);
let language = preferredLanguage();
const say = (key, fields) => message('wallet', language, key, fields);
const config = await fetch('/config').then(res=>{
  if(!res.ok)throw Error('Network unavailable');
  return res.json();
}).catch(()=>{
  const alert = document.createElement('p');
  alert.className = 'status';
  alert.setAttribute('role','alert');
  alert.lang = language;
  alert.translate = false;
  alert.textContent = say('unavailable');
  document.body.prepend(alert);
  return null;
});
if(!config)throw Error('Unable to load the local deployment.');
if(config.persistent){
  $('local-retention').textContent='Use a test wallet. Names, posts and encrypted messages stay on this computer across restarts. Save a recovery code before switching browsers.';
  document.querySelector('#wallet-page .badge').textContent='Local chain 1337 · Saved';
}
let socialUI;
const funded=config.actions?.funded ? await import('/funded-actions.mjs') : null;
const changes=funded?(await import('/changes.mjs')).mountChanges(config,()=>wallet):null;
const actionTarget=()=>$('wallet-page').hidden?$('feedback'):$('action-receipt');
let fundsRequest=0,fundsTimer;
if (!funded) language = 'en';
let gasAmount = null, gasMissing = false;
function paintGas(){
  $('gas').textContent = gasMissing ? say('balanceMissing') :
    gasAmount === null ? say('seeFunds') : say('gasBalance', {amount:gasAmount});
}
const t=()=>copy[language];
function walletLanguage(){
  const root=$('wallet-page');
  root.lang=language;
  labelPortal(root,'wallet',language);
  root.querySelector('.badge').textContent=say(config.persistent?'savedChain':'localChain');
  $('local-retention').textContent=say(config.persistent?'persistent':'retention');
  $('terms-scope').lang=language;
  for (const el of root.querySelectorAll('.topbar,.funds,.identity,#funded,#runtime')) el.translate=false;
  for (const option of $('wallet-choice').options) {
    if(option.dataset.generic)option.textContent=say('browserWallet');
  }
  paintGas();
  $('operation').labels[0].id='operation-label';
  const card=$('action-history').closest('.activity');
  card.lang=language;card.translate=false;
  card.querySelector('h2').textContent=t().activity;
  card.querySelector('a').textContent=t().followingLink;
  card.querySelector('p').textContent=t().historyNote+' '+t().pending;
  $('history-label').textContent=t().savedAction;
  $('recover-action').textContent=t().recheck;
  $('original-author').lang=language;$('original-author').translate=false;
  const label=t();
  for(const id of ['quote','offer','distribution','terms','fee','fee-label','sign-action','operation',
    'runtime-title','credit-note','registration-warning','argument-label','funded-controls','action-status',
    'inspect-action','review','approve','register','funded-amounts','operation-label']){
    $(id).translate=false;$(id).lang=language;
  }
  for(const [id,key] of Object.entries({review:'price',approve:'allow',register:'register','operation-label':'action',
    'inspect-action':'reviewAction','sign-action':'sign','runtime-title':'heading','registration-warning':'carry','credit-note':'carry'}))
    $(id).textContent=label[key];
  for(const option of $('operation').options)option.textContent=label[option.value];
  for(const button of document.querySelectorAll('[data-money]'))button.textContent=label[button.dataset.money];
  $('funded-amounts').querySelectorAll('dt').forEach((el,i)=>{
    el.textContent=[label.available+' CAW',label.staked,label.direct,label.rewards][i];
  });
  $('terms-language').value=language;
  $('registration-warning').hidden=$('terms-options').hidden=false;
  $('credit-note').hidden=$('operation').value!=='deposit';
  $('terms-scope').textContent=say('scope');
}

async function refreshFunds(){
  if(!funded)return;
  clearTimeout(fundsTimer);
  const version=++fundsRequest,name=$('name').value;
  const message=$('funded-owner');
  const fields=['credit','stake','direct','rewards'];
  for(const field of fields){
    const value=$('funded-'+field);
    value.textContent='—';
    value.parentElement.classList.remove('precise');
  }
  $('funded-controls').hidden=true;
  if(!account||!name){message.textContent=say('needName');return;}
  message.textContent=say('checkingName', {name});
  try{
    await check();
    const funds=await funded.readFunds(config,provider,name);
    if(version!==fundsRequest)return;
    for(const field of fields){
      const value=$('funded-'+field);
      value.textContent=formatAmount(funds[field]);
      value.parentElement.classList.toggle('precise',value.textContent.length>10);
    }
    const own=funds.owner===account;
    $('funded-controls').hidden=!own;
    message.textContent=say(own?'yours':'another',{name,period:funds.epoch});
  }catch{
    if(version===fundsRequest)message.textContent=say('missingAccount');
  }
}
if(funded){
  $('funded').hidden=false;
  $('funded-refresh').onclick=refreshFunds;
  $('operation').add(new Option('Stake username credit','stake'));
  $('operation').add(new Option('Unstake to username','unstake'));
  walletLanguage();
  for(const button of document.querySelectorAll('[data-money]'))button.onclick=()=>{
    $('operation').value=button.dataset.money;
    $('operation').onchange();
    $('argument').focus();
    $('runtime').scrollIntoView({block:'center'});
  };
  window.addEventListener('hashchange',()=>{if(['#wallet','#runtime'].includes(location.hash))void refreshFunds();});
  document.querySelectorAll('a[href^="/checkpoint/following"]').forEach(a=>{a.href='#following';});
}
$('wallet-page').hidden=!!config.actions;
const verifyPayment=config.actions?(await import('/payment-evidence.mjs')).verifyPayment:null;
const formatAmount=wei=>{
  const [whole,fraction]=formatEther(wei).split('.');
  return BigInt(whole).toLocaleString('en-US')+(fraction==='0'?'':'.'+fraction);
};
for(const [label,value] of Object.entries({rpc:config.endpoint,registry:config.registry,token:config.token,sink:config.sink})){
  const term=document.createElement('dt'),description=document.createElement('dd');
  term.dataset.word=label;term.textContent=say(label);description.textContent=value;$('network').append(term,description);
}
$('status').textContent=say('initial');
$('fund').hidden=!!config.readOnly;
$('operator').hidden=!config.readOnly;
$('legacy-post').hidden=!!config.actions;
let lookupVersion=0;
function clearOffer(){
  lookupVersion++;
  $('offer').textContent='';
  $('check-name').disabled=false;
  $('identity-state').textContent=say('nft');
}
function validName(name){
  if(!/^[a-z0-9]+$/.test(name))throw Error(t().badName);
}
// Make the exact registration string visible before quoting or checking it.
function acceptName(){
  const field=$('name'),value=typedName(field.value);
  if(value!==field.value){field.value=value;field.dispatchEvent(new Event('input'));}
  return value;
}
$('check-name').onclick=async()=>{
  const name=acceptName(),version=++lookupVersion;
  $('check-name').disabled=true;
  $('offer').textContent=say('checking');
  $('offer').dataset.tone='';
  try{
    validName(name);
    const response=await fetch('/name-quote/'+name);
    if(!response.ok)throw Error(say('failedCheck'));
    const result=await response.json();
    if(lookupVersion!==version||name!==result.name)return;
    const available=result.owner===ZeroAddress;
    $('identity-state').textContent=available?say('available'):say('registered');
    $('offer').textContent=available
      ? say('priceAt',{name,amount:formatAmount(result.price),block:result.blockNumber})
      : say('ownerAt',{name,owner:result.owner,block:result.blockNumber});
  }catch(e){
    if(version===lookupVersion){$('offer').dataset.tone='error';$('offer').textContent=e.message;}
  }finally{if(version===lookupVersion)$('check-name').disabled=false;}
};
$('name').addEventListener('keydown',e=>{if(e.key==='Enter')$('check-name').click();});
clearOffer();
const chooser = $('wallet-choice');
const wallets = [];
let wallet;
const registryAbi = ['function lookup(string) view returns(uint256,address)','function register(string)','function ownerOf(uint256) view returns(address)','function usernameOf(uint256) view returns(string)','event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)'];
const tokenAbi = ['function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)','function approve(address,uint256) returns(bool)'];
let actionReview=null,walletVersion=0,historyMissing=false;
const historyPrefix='caw-action:'+config.genesis+':'+config.registry+':'+config.token+':';
function loadHistory(selected){
  const list=$('action-history');
  list.replaceChildren();
  historyMissing=false;
  if(account){
    const prefix=historyPrefix+account+':';
    let keys=[];
    try{keys=Object.keys(localStorage).filter(k=>k.startsWith(prefix));}
    catch{historyMissing=true;}
    for(const k of keys){
      const hash=k.slice(prefix.length);
      let label=hash;
      try{
        const {payment}=JSON.parse(localStorage.getItem(k));
        if(payment){
          const known=Array.from($('operation').options).some(option=>option.value===payment.kind);
          const action=known?t()[payment.kind]:say('savedAction');
          label=(payment.approval?say('approve')+' · ':'')+action+' · '+formatAmount(payment.amount)+' CAW · '+hash;
        }
      }catch{/* Keep a damaged record selectable so the user can diagnose it. */}
      list.add(new Option(label,hash));
    }
    if(selected)list.value=selected;
  }
  refresh();
}
let account,provider,registry,token,review,busy=false,epoch=0;
const key='caw-registration:'+config.genesis+':'+config.registry;
function saved(){try{return JSON.parse(localStorage.getItem(key));}catch{return null;}}
function refresh(){
  for(const k of ['connect','fund','review','approve','register','recheck']) $(k).disabled=busy;
  $('inspect-action').disabled=busy||!account;
  $('terms-language').disabled=busy;
  if($('feed-language'))$('feed-language').disabled=busy;
  $('sign-action').disabled=busy||!actionReview;
  $('recover-action').disabled=busy||!account||!$('action-history').value;
  $('action-history').disabled=busy||!account||!$('action-history').length;
  const empty=!$('action-history').length;
  for(const id of ['history-label','action-history','recover-wrap'])$(id).hidden=empty;
  $('empty-history').hidden=!empty;
  $('empty-history').textContent=historyMissing?say('storage'):account?t().none:t().connectHistory;
  const name=$('name').value;
  for(const link of document.querySelectorAll('a[href^="/checkpoint/following"]')){
    const fragment=/^[a-z0-9]+$/.test(name)?'#name='+name:'';
    link.setAttribute('href','/checkpoint/following?from=wallet'+fragment);
  }
  chooser.disabled=busy || wallets.length<2;
  $('fund').disabled ||= !account||config.readOnly;
  $('review').disabled ||= !account;
  $('connection').textContent=account?say('connected'):say('disconnected');
  $('connect').textContent=account?say('refreshWallet'):say('connect');
  $('no-wallet').hidden=wallets.length>0;
  $('enter-feed').hidden=!account||!config.actions;
  $('acting-as').textContent=$('name').value?'@'+$('name').value:say('unnamed');
  $('approve').disabled ||= !review || review.approved;
  $('register').disabled ||= !review?.approved;
  $('recheck-wrap').hidden=!saved();
}
async function balances(){
  if(!account)return;
  if(funded&&!$('wallet-page').hidden)void refreshFunds();
  const a=account,v=walletVersion;
  try{
    const [amount,gas]=await Promise.all([token.balanceOf(a),provider.getBalance(a)]);
    if(v!==walletVersion||a!==account)return;
    $('balance').textContent=formatAmount(amount);
    gasAmount=formatAmount(gas);gasMissing=false;paintGas();
  }catch{
    if(v!==walletVersion||a!==account)return;
    $('balance').textContent='—';
    gasAmount=null;gasMissing=true;paintGas();
  }
}
function invalidate(){epoch++;actionReview=null;$('original').hidden=true;$('original-body').textContent='';$('action-status').textContent='';$('terms').textContent='';delete $('terms').dataset.holder;$('payment-record').hidden=true;$('payment-record').open=false;$('payment-record').querySelectorAll('pre').forEach(el=>el.textContent='');review=null;$('quote').textContent='';refresh();}
function reset(){
  walletVersion++;
  changes?.clear();
  account=null;
  void refreshFunds();
  $('balance').textContent='—';
  gasAmount=null;gasMissing=false;paintGas();
  $('status').dataset.tone='';
  clearOffer();
  for(const k of ['account','receipt','action-receipt','status'])$(k).textContent='';
  loadHistory();invalidate();
  socialUI?.reset();
}
function addWallet(candidate,label){
  if(!candidate || typeof candidate.request!=='function')return;
  const existing=wallets.indexOf(candidate);
  if(existing!==-1){
    if(label){chooser.options[existing].textContent=label;delete chooser.options[existing].dataset.generic;}
    return;
  }
  const index=wallets.push(candidate)-1;
  const option=new Option(label || say('browserWallet'),String(index));
  if(!label)option.dataset.generic='1';
  chooser.add(option);
  if(!wallet)wallet=candidate;
  for(const event of ['chainChanged','accountsChanged']){
    candidate.on?.(event,()=>{if(wallet===candidate)reset();});
  }
  refresh();
}
chooser.onchange=()=>{
  wallet=wallets[chooser.selectedIndex];
  provider=null;registry=null;token=null;
  $('receipt').textContent='';
  $('status').textContent=say('selectWallet');
  reset();
};
window.addEventListener('eip6963:announceProvider',event=>{
  const detail=event.detail;
  if(typeof detail?.info?.name==='string')addWallet(detail.provider,detail.info.name);
});
window.dispatchEvent(new Event('eip6963:requestProvider'));
addWallet(window.ethereum);
$('name').addEventListener('input',()=>{
  if(funded){
    ++fundsRequest;
    clearTimeout(fundsTimer);
    $('funded-controls').hidden=true;
    $('funded-owner').textContent=say('chooseName');
    for(const key of ['credit','stake','direct','rewards'])$('funded-'+key).textContent='—';
    if(!$('wallet-page').hidden)fundsTimer=setTimeout(refreshFunds,250);
  }
  socialUI?.nameChanged();clearOffer();invalidate();$('status').textContent='';$('receipt').textContent='';
});
async function check(){
  if (!wallet) throw Error(say('needWallet'));
  if (await wallet.request({method:'eth_chainId'})!=='0x539' ||
      (await wallet.request({method:'eth_getBlockByNumber',params:['0x0',false]}))?.hash!==config.genesis)
    throw Error(say('chain', {endpoint:config.endpoint}));
  if(account && (await wallet.request({method:'eth_accounts'}))[0]?.toLowerCase()!==account.toLowerCase()) throw Error(say('reconnect'));
}
function action(k,fn){
  $(k).onclick=async()=>{
    if(busy)return;
    const version=walletVersion,original=$(k).textContent;
    const social=k.endsWith('-action');
    const status=$('status'),local=$('action-status');
    busy=true;refresh();$(k).textContent=say('working');
    status.dataset.tone=local.dataset.tone='';
    status.textContent=local.textContent='';
    try{
      return await fn();
    }catch(e){
      if(version===walletVersion){
        status.dataset.tone=local.dataset.tone='error';
        status.textContent=explainError(e,t());
      }
    }finally{
      if(social && version===walletVersion)local.textContent=status.textContent;
      if(account && !['inspect-action','review'].includes(k))await balances();
      $(k).textContent=original;
      busy=false;refresh();
    }
  };
}
action('connect',async()=>{
  if(!wallet) throw Error(say('enable'));
  if(await wallet.request({method:'eth_chainId'})!=='0x539'){
    try{await wallet.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x539'}]});}
    catch(e){if(e.code!==4902)throw e;await wallet.request({method:'wallet_addEthereumChain',params:[{chainId:'0x539',chainName:'Community CAW local',rpcUrls:[config.endpoint],nativeCurrency:{name:'Test ether',symbol:'ETH',decimals:18}}]});}
  }
  await check();await wallet.request({method:'eth_requestAccounts'});await check();
  const chosen=wallet,selected=getAddress((await chosen.request({method:'eth_accounts'}))[0]);
  if(chosen!==wallet)throw Error(say('reconnect'));
  if(account && account!==selected)reset();
  provider=new BrowserProvider(chosen,undefined,{cacheTimeout:-1});account=selected;
  registry=new Contract(config.registry,registryAbi,provider); token=new Contract(config.token,tokenAbi,provider);
  loadHistory();socialUI?.connected();$('account').textContent=account;$('status').textContent=config.readOnly?say('connectedNoFunds'):say('connectedFunds');invalidate();
});
action('fund',async()=>{await check();const a=account;invalidate();$('status').textContent=say('funding');
  const res=await fetch('/fund/'+a,{method:'POST',headers:{'x-local-fixture':'1'}});if(!res.ok)throw Error(await res.text());$('status').textContent=say('funded');});
async function snapshot(name){
  validName(name);
  const [price,owner]=await registry.lookup(name);
  if(owner!==ZeroAddress)throw Error(say('taken', {owner}));
  const allowance=await token.allowance(account,config.registry);
  if(await token.balanceOf(account)<price)throw Error(say('insufficient', {amount:formatAmount(price)}));
  return {name,price,approved:allowance>=price,account};
}
action('review',async()=>{acceptName();invalidate();const n=epoch;await check();if(n!==epoch)return;
  const r=await snapshot($('name').value);if(n!==epoch)return;
  clearOffer();review=r;
  $('quote').textContent=['@'+r.name+' · '+formatAmount(r.price)+' '+t().cost,
    r.approved?t().enough:t().spender+' '+config.registry,
    t().sink+' '+config.sink,t().recipient+' '+account,t().gas].join('\n');
  $('status').textContent=r.approved?t().loaded:t().need;});
async function submit(kind){
  const r=review,n=epoch,version=walletVersion;await check();const fresh=await snapshot(r.name);
  if(n!==epoch||fresh.price!==r.price||fresh.account!==r.account||$('name').value!==r.name)throw Error(say('reviewName'));
  const approve=kind==='approve';
  if(!approve&&!fresh.approved)throw Error(say('approveFirst'));
  const target=approve?token:registry;
  const data=approve?token.interface.encodeFunctionData('approve',[config.registry,r.price]):registry.interface.encodeFunctionData('register',[r.name]);
  await check();if(n!==epoch)throw Error(say('changed'));
  const hash=await wallet.request({method:'eth_sendTransaction',params:[{from:r.account,to:target.target,data,chainId:'0x539'}]});
  if(version!==walletVersion)return;
  $('status').textContent=(funded?t().pending+'\n':'Submitted ')+hash;
  if(!approve)changes?.submitted($('receipt'),r.name,hash,t().pending);
  if(!approve){
    const record={hash,name:r.name,account:r.account};
    clearOffer();localStorage.setItem(key,JSON.stringify(record));invalidate();
    try{await verify(record);}catch(error){if(version===walletVersion)changes?.clear();throw error;}
    return;
  }
  const receipt=await minedReceipt(provider,hash);
  if(version!==walletVersion)return;
  if(receipt?.status!==1)throw Error(say('approvalPending'));
  if(verifyPayment){
    const tx=await provider.getTransaction(hash);
    if(tx?.from!==r.account || tx.to!==config.token || tx.value!==0n || tx.data!==data || tx.blockHash!==receipt.blockHash)
      throw Error(say('badApproval'));
    verifyPayment(receipt.logs,config.token,{kind:'register',sender:r.account,target:config.registry,amount:String(r.price),approval:true});
  }
  if(n!==epoch)return;
  await check();const updated=await snapshot(r.name);
  if(n!==epoch)return;
  review=updated;
  $('status').textContent=say('approved');
}
action('approve',()=>submit('approve'));action('register',()=>submit('register'));
async function verify(record){
  const version=walletVersion;
  $('receipt').textContent='';
  await check();const p=new BrowserProvider(wallet),rc=await minedReceipt(p,record.hash,45000);
  if(!rc)throw Error(say('stillPending'));
  if(rc.status!==1)throw Error(say('registrationFailed'));
  const iface=new Interface(registryAbi),tid=BigInt(id(record.name));
  const tx=await p.getTransaction(record.hash);
  if(tx?.to!==config.registry||tx.from!==record.account||tx.data!==iface.encodeFunctionData('register',[record.name])||tx.value!==0n)throw Error(say('mismatch'));
  const minted=rc.logs.some(l=>{if(l.address!==config.registry)return false;try{const e=iface.parseLog(l);return e?.name==='Transfer'&&e.args.from===ZeroAddress&&e.args.to===record.account&&e.args.tokenId===tid;}catch{return false;}});
  const at={blockHash:rc.blockHash,requireCanonical:true};
  async function read(method){const data=iface.encodeFunctionData(method,[tid]);const raw=await wallet.request({method:'eth_call',params:[{to:config.registry,data},at]});return iface.decodeFunctionResult(method,raw)[0];}
  if(!minted||await read('ownerOf')!==record.account||await read('usernameOf')!==record.name)throw Error(say('badOwner'));
  let payment='';
  if(verifyPayment){
    const data=iface.encodeFunctionData('lookup',[record.name]);
    const raw=await wallet.request({method:'eth_call',params:[{to:config.registry,data},at]});
    const [price]=iface.decodeFunctionResult('lookup',raw);
    payment=verifyPayment(rc.logs,config.token,{kind:'register',sender:record.account,target:config.sink,amount:String(price)});
  }
  await check();
  if(version!==walletVersion)return;
  if(!$('name').value){$('name').value=record.name;clearOffer();invalidate();}
  if($('name').value===record.name)$('identity-state').textContent=say('registered');
  $('receipt').textContent=['@'+record.name,payment,'Owner: '+record.account,'Transaction: '+record.hash,'Block '+rc.blockNumber+': '+rc.blockHash].join('\n');
  $('status').textContent=say('verified');
  void changes?.verify($('receipt'),record.hash,[record.name],{sender:record.account,to:config.registry,
    data:iface.encodeFunctionData('register',[record.name])});
}
action('recheck',async()=>{changes?.clear();if(!saved())throw Error(say('missingRegistration'));await verify(saved());});
refresh();
void refreshFunds();

if(config.actions){
  const runtime=funded||await import('/runtime-actions.mjs');
  const {prepareAction}=runtime;
  const actionInfo=funded?runtime.paymentInfo:runtime.actionInfo;
  document.querySelectorAll('[data-runtime]').forEach(link=>link.hidden=false);
  $('runtime').hidden=false;
  $('legacy-post').hidden=true;
  function updateCounter(){
    const post=$('operation').value==='post',count=Array.from($('argument').value).length;
    $('counter').textContent=post?count+' / 420':'';
    $('counter').dataset.tone=post&&count>420?'error':'';
  }
  $('argument').oninput=()=>{invalidate();updateCounter();};
  function operationTerms(){
    const kind=$('operation').value,quote=actionInfo(kind),{fee,terms}=quote,label=t();
    $('argument').rows=kind==='post'?3:2;
    $('argument').placeholder={post:say('postPrompt'),like:'0x…',recaw:'0x…',follow:'newhunter'}[kind]||'0.00';
    $('fee-label').textContent=fee?label.fee:label.direction;
    $('credit-note').hidden=!funded||kind!=='deposit';
    $('fee').textContent=fee?fee.toLocaleString('en-US')+' CAW':label[kind+'Path'];
    $('distribution').textContent=funded?splitText(label,kind,quote):terms[0].toUpperCase()+terms.slice(1)+ (fee?' CAW.':'.');
    updateCounter();
    $('argument-label').textContent=label[{post:'text',like:'hash',recaw:'hash',follow:'name'}[kind]||'amount'];
    invalidate();
  }
  $('operation').onchange=()=>{$('argument').value='';operationTerms();};
  function chooseLanguage(value){
    if(!funded||busy||$('confirm')?.open){$('terms-language').value=language;return;}
    const next=localeFor(value);
    if(next===language)return;
    const reviewing=Boolean(review||actionReview);
    language=next;
    try{localStorage.setItem('local-action-language',language);}catch{}
    walletLanguage();
    operationTerms();
    clearOffer();
    loadHistory($('action-history').value);
    void refreshFunds();
    $('status').textContent=reviewing?say('reviewCleared'):'';
    socialUI?.languageChanged();
  }
  $('terms-language').onchange=()=>chooseLanguage($('terms-language').value);
  // Browser back from an independent tool can restore a select with no
  // matching option. Start with an empty draft and a valid action.
  if(!$('operation').value)$('operation').value='post';
  $('operation').onchange();
  const draft=new URLSearchParams(location.hash.slice(1));
  const kind=draft.get('draft'),hash=draft.get('post'),name=draft.get('name');
  if(['like','recaw'].includes(kind) && /^0x[0-9a-fA-F]{64}$/.test(hash) && name && /^[a-z0-9]+$/.test(name)){
    $('name').value=name;
    $('operation').value=kind;$('operation').onchange();
    $('argument').value=hash;
    $('action-status').textContent=say('fromFollowing');
    history.replaceState(null,'','/');
  }
  async function inspect(){
    validName($('name').value);
    await check();
    return prepareAction(config,provider,account,$('operation').value,$('name').value,$('argument').value);
  }
  action('inspect-action',async()=>{
    acceptName();
    if($('operation').value==='follow')$('argument').value=typedName($('argument').value);
    invalidate();const n=epoch,r=await inspect();
    if(n!==epoch)return;
    const label=t();
    const reaction=funded&&reactionReview(label,r,actionInfo(r.payment.kind),config.token);
    const terms=reaction?[reaction.title,reaction.split,reaction.who,reaction.from,label.gas,
      label.distribution,label.pending,label.final].join('\n'):
      funded?reviewLines(label,r,actionInfo(r.payment.kind),config.token):r.summary;
    if(funded){
      const record=$('payment-record');
      record.hidden=false;
      if(reaction)$('terms').dataset.holder=reaction.state;
      record.querySelector('summary').textContent=reaction?label.records:label.details;
      const translated=record.querySelector('.wallet-record');
      translated.hidden=!reaction;
      translated.textContent=reaction?reaction.details:'';
      record.querySelector('pre[lang="en"]').textContent=r.summary;
    }
    if(r.original){
      $('original-author').textContent=label.originalPost+' @'+r.original.name;
      $('original-body').textContent=r.original.body;
      $('original').hidden=false;
    }
    $('terms').textContent=(r.needsApproval?label.another:label.ready)+'\n'+terms;
    $('sign-action').textContent=r.needsApproval?label.approve:label.sign;
    actionReview=r;
    return r;
  });
  async function showReceipt(record,p,version,wait){
    const {hash,sender,to,data,approval}=record;
    const rc=wait?await minedReceipt(p,hash):await p.getTransactionReceipt(hash);
    if(version!==walletVersion)return;
    if(!rc)throw Error(t().missing);
    const tx=await p.getTransaction(hash);
    const block=await p.getBlock(rc.blockNumber);
    if(version!==walletVersion)return;
    if(rc.hash!==hash||rc.from!==sender||tx?.from!==sender||tx.hash!==hash||
       tx.to!==to||tx.data!==data||tx.value!==0n||tx.blockHash!==rc.blockHash||block?.hash!==rc.blockHash)
      throw Error(say('wrongRecord'));
    if(rc.status!==1)throw Error(t().reverted+' '+hash);
    let evidence='Saved before payment verification. Only the transaction was checked.';
    if(record.payment?.funded){
      if(!funded)throw Error('The saved payment belongs to a funded deployment.');
      evidence=funded.verifyFundedPayment(rc.logs,config,record);
    }else if(record.payment){
      const {kind,target,amount,recipient}=record.payment;
      const role={post:'posts',like:'likes',recaw:'recaw',follow:'follow',deposit:'vault',withdraw:'vault'}[kind];
      if(!role || target!==getAddress(config.actions[role]) || to!==(approval?config.token:target))
        throw Error(say('wrongLedger'));
      evidence=verifyPayment(rc.logs,config.token,{kind,sender,target,amount,approval,recipient});
    }
    $('action-receipt').textContent=(approval?'Approval mined. Review the action again.':'Action mined.')+' '+hash+'\n'+evidence+' · block '+rc.blockNumber+'\nWallet '+sender;
    $('status').textContent='';
    if(record.payment?.funded && !approval){
      const {name,payee}=record.payment;
      void changes.verify(actionTarget(),hash,payee?[name,payee]:[name],record);
    }else changes?.clear();
    return {hash,evidence,approval,block:rc.blockNumber};
  }
  $('action-history').onchange=()=>{changes?.clear();$('action-receipt').textContent='';refresh();};
  action('recover-action',async()=>{
    changes?.clear();
    const version=walletVersion,p=provider,hash=$('action-history').value,sender=account;
    $('action-receipt').textContent='';
    await check();
    if(version!==walletVersion)return;
    const record=JSON.parse(localStorage.getItem(historyPrefix+sender+':'+hash));
    if(record?.sender!==sender||record.hash!==hash)throw Error(say('wrongContext'));
    await showReceipt(record,p,version,false);
  });
  action('sign-action',async()=>{
    const n=epoch,old=actionReview;
    let r;
    try{r=await inspect();await check();}
    catch(e){invalidate();throw e;}
    if(n!==epoch||!old||JSON.stringify(old)!==JSON.stringify(r)){invalidate();throw Error(t().changedReview);}
    const sender=account,p=provider,version=walletVersion;
    invalidate();
    const hash=await wallet.request({method:'eth_sendTransaction',params:[{...r.tx,from:sender,chainId:'0x539'}]});
    const record={hash,sender,to:getAddress(r.tx.to),data:r.tx.data,approval:r.needsApproval,payment:r.payment};
    localStorage.setItem(historyPrefix+sender+':'+hash,JSON.stringify(record));
    if(version!==walletVersion)return;
    loadHistory(hash);
    $('action-receipt').textContent=(funded?t().pending+'\n':'Submitted ')+hash;
    if(!record.approval && record.payment?.funded)changes.submitted(actionTarget(),record.payment.name,hash,t().pending);
    try{return await showReceipt(record,p,version,true);}
    catch(e){
      if(version===walletVersion)changes?.clear();
      if(version===walletVersion && e.code==='TIMEOUT'){
        $('status').textContent=t().missing;
        return;
      }
      throw e;
    }
  });
  // Both views use one signer, the same review and the same receipt checks.
  const setName=name=>{
    if($('name').value===name)return;
    $('name').value=name;
    $('name').dispatchEvent(new Event('input'));
  };
  const api={
    config,changes,language:()=>language,chooseLanguage,getAccount:()=>account,getWallet:()=>wallet,getName:()=>$('name').value,
    getBalance:()=>$('balance').textContent,refreshBalance:balances,setName,actionInfo,
    beginHandoff(){
      if(busy)return false;
      busy=true;
      invalidate();
      return true;
    },
    endHandoff(){busy=false;refresh();},
    async review(kind,value,identity){
      if(busy||!account)throw Error(say('connectBefore'));
      setName(identity);
      $('operation').value=kind;
      $('operation').onchange();
      $('argument').value=value;
      $('argument').oninput();
      const result=await $('inspect-action').onclick();
      if(!result || result!==actionReview)throw Error($('status').textContent||say('retry'));
      return result;
    },
    async sign(reviewed){
      if(busy||!reviewed||reviewed!==actionReview)throw Error(say('changedDraft'));
      const result=await $('sign-action').onclick();
      if(!result)throw Error($('status').textContent||say('savedTx'));
      return result;
    },
    cancel(){if(!busy)invalidate();}
  };
  try{
    const {mountSocial}=await import('/social.mjs');
    socialUI=mountSocial(api);
  }catch(error){
    $('wallet-page').hidden=false;
    $('social').hidden=true;
    $('status').textContent=say('feedUnavailable');
    console.error(error);
  }
}
