// Local review build only. This component receives labels, never an RPC client,
// signer, wallet, mutable intent, authorized packet, EVM proof or relay handle.
import catalogs from './wallet-labels.mjs';
import {startLanguage} from './locale.mjs';
import {messages} from './labels.mjs';
const find=id=>document.getElementById(id);
const reviewer=messages(catalogs.en);
const make=(tag,id)=>{
  const item=document.createElement(tag);
  if(id)item.id=id;
  return item;
};
const picker=make('div','languages');
for(const [id,label] of [['en','English'],['ja','日本語']]){
  const b=make('button','language-'+id);
  b.lang=id;
  b.dataset.language=id;
  b.type='button';
  b.textContent=label;
  picker.append(b);
}
document.documentElement.translate=false;
document.querySelector('header').append(picker);
const i18n=startLanguage(catalogs);
const bind=(node,key,args)=>i18n.bind(node,key,args);
const leaf=(node,val)=>{
  const {id,args}=reviewer.identify(val);
  return bind(node,id,args);
};
const slot=(tag,key,args)=>bind(make(tag),key,args);
const trial=!!find('action');
const literal=(node,text)=>{
  delete node.dataset.msg;
  delete node.dataset.values;
  node.textContent=text;
};
for(const node of document.querySelectorAll('h1,h2,header #badge,.landscape p,section > p:not([id]),#accountHint,#balance,section button,#reviewPanel button,#accountPanel button,#op option,#targetLabel')){
  if(node.textContent)leaf(node,node.textContent);
}
for(const item of document.querySelectorAll('label')){
  const text=item.firstChild;
  if(text.nodeType===Node.TEXT_NODE && text.textContent.trim()){
    text.replaceWith(leaf(make('span'),text.textContent.trim()));
  }
}
for(const [sel,key] of [['proofPanel','prove'],['action','funded'],['reviewPanel','before'],['result','receipt']]){
  if(find(sel))bind(find(sel).querySelector('.overline'),'wallet.'+key);
}
document.querySelector('footer').replaceChildren(slot('span','wallet.access'));
const name=document.querySelector('.landscape .overline');
if(name)name.lang='en';
if(trial){
  document.querySelector('.landscape').append(slot('p','wallet.offline'));
  const panel=find('reviewPanel');
  const original=make('details','source');
  const raw=make('div','rawReview');
  raw.lang='en';
  original.append(slot('summary','review.source'),raw);
  find('summary').after(original);
  const digest=slot('div','review.key');
  digest.id='digestLabel';
  find('digest').before(digest);
  const risk=slot('p','review.amounts');
  risk.id='variation';
  const relay=slot('p','review.relay');
  relay.id='authorizes';
  panel.querySelector('.row').before(slot('p','review.fee'),risk,relay);
  find('reports').before(slot('p','review.direction'));
}
let invalid=false;
export function review(summary,op,digest){
  const area=find('summary');
  invalid=true;
  area.replaceChildren();
  find('rawReview').textContent=summary.join('\n');
  find('source').open=false;
  find('variation').hidden=op!=='move';
  find('authorizes').hidden=!digest;
  find('digestLabel').hidden=!digest;
  try{
    const {header,items}=reviewer.lines(summary,op);
    if(header)area.append(slot('span','review.op-'+op),' · @'+header[2]+'\n');
    for(const [i,{id,args}] of items.entries()){
      if(i)area.append('\n');
      area.append(slot('span',id,args));
    }
    invalid=false;
  }catch{
    area.replaceChildren(slot('b','review.failed'));
  }
}
// Never enable anything. The adapter's original state machine runs first.
// Keep discard/status usable even if this presentation boundary changes.
export function guard(){
  if(!invalid)return;
  for(const name of ['sign','submit','estimate'])find(name).disabled=true;
}
export function display(id,text){
  const el=find(id);
  if(text===''||['address','hash','digest'].includes(id)||id==='balance'&&/^[0-9.]+ (?:Sepolia|local) ETH$/.test(text)){
    literal(el,text);
    return;
  }
  try{leaf(el,text);}
  catch{
    if(['gas','routeHint','submit'].includes(id))invalid=true;
    bind(el,id==='notice'?'wallet.failure':'wallet.incomplete');
  }
}
export function routes(){
  for(const item of find('route').options)leaf(item,item.text);
}
const roles={payer:'paying',recipient:'receiving','new name':'new',account:'subject','transferred name':'subject'};
export function resultTitle(el,name,operation,role){
  const op=operation==='transfer'?'move':operation==='reCAW'?'recaw':operation;
  const label=roles[role];
  if(!label || !Object.hasOwn(catalogs.en,'wallet.'+op))throw Error('Unknown account change');
  el.append('@'+name+' · ',slot('span','wallet.'+op),' · ',slot('span','review.'+label));
}
export function resultLine(el,field,before,after){
  const key={owner:'owner',epoch:'serial',stake:'staked',credit:'credit',direct:'direct',rewards:'rewards'}[field];
  el.append(slot('span','review.'+key),' · '+before+' → '+after+(['owner','epoch'].includes(field)?'':' tCAW'));
}
