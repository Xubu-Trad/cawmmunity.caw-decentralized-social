// Build-time presentation only. No state, callbacks, command names or feature
// switches in the browser. The Worker separately owns the Journal-only API.
import {format} from '../access/locale.mjs';

export const locked = Object.freeze({
  walletOps: Object.freeze(['connect','claim']),
  namesOps: Object.freeze(['register','transfer']),
  fundOps: Object.freeze(['deposit','withdraw','stake','unstake']),
  socialOps: Object.freeze(['post','like','recaw','follow']),
  relayOps: Object.freeze(['sponsor','sign','broadcast'])
});

// These are explanations, never interactive imitations of a transaction button.
// Keep English meaningful without scripts and let the existing reader bind text.
export function availability(messages, surface) {
  if (!['guide','journal','ledger'].includes(surface)) throw Error('Unknown reading surface');
  const proof = surface === 'ledger';
  const word = (id, tag='span') => {
    const key=id.includes('.')?id:'globe.'+id;
    if (!Object.hasOwn(messages,key)) throw Error('Missing availability copy '+key);
    const value=format(messages[key]).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    return '<'+tag+' data-msg="'+key+'">'+value+'</'+tag+'>';
  };
  const note=(label,copy,ref,action)=>'<div class="access-note">'+word(label,'strong')+
    word(copy,'p')+'<a href="'+ref+'"'+(ref.startsWith('#')?'':' data-cross')+'>'+word(action)+'</a></div>';
  const field = (id) => word(id,'dt') +
    '<dd><span aria-hidden="true">—</span><span class="visually-absent">'+word('unavailable')+'</span></dd>';
  const group=(label,values)=>'<div class="access-note">'+word(label,'strong')+'<dl>'+
    values.map(field).join('')+'</dl></div>';
  const ledger = '<div class="access-explainer">'+word('accountView','h2')+word('accountWhy','p')+
    '<div class="access-columns">'+group('walletOwn',['walletAsset','walletGas'])+
    group('nameOwn',['currentName','creditLine','stakeLine','rewardsLine'])+
    group('earnedLine',['earningsDirect','earningsStake'])+'</div>'+word('explains','p')+'</div>';
  const guide=surface==='guide';
  const reading = proof?'':'<div class="access-columns">'+
    (guide?note('available','guideNow','decisions.html#q01','decision.link'):
      note('available','hosted','#journal','home.enter'))+
    note('example','examples',guide?'tech.html#explore':'#explore','nav.fees')+
    note('readOnly','proofOnly','ledger.html','edition.ledger')+'</div>';
  const seal = '<span class="seal-icon" aria-hidden="true"><i></i></span>';
  return '<details class="availability" data-surface="'+surface+'">'+
    '<summary>'+seal+'<span class="availability-lead">'+word('phase','b')+word('off')+'</span>'+
    '<span class="availability-open">'+word(proof?'ledgerTitle':'explore')+'</span></summary>'+
    '<div class="availability-body">'+(proof?ledger:reading)+
    '<div class="access-locked">'+word('locked','strong')+word('reason','p')+'<ul>'+
    Object.keys(locked).map(k=>word(k,'li')).join('')+'</ul></div></div></details>';
}

// Reject accidental transaction or offline-cache entry points in the reading
// output. A release still requires a byte-for-byte comparison with the pinned
// inventory. This check is a regression guard, not a substitute for review.
export function checkReadingSource(name,bytes){
  if(!/\.(?:js|mjs|html)$/.test(name))return;
  if(/(?:window|globalThis)\s*\.\s*ethereum\b|eip6963:|wallet_(?:switch|add)EthereumChain|eth_(?:requestAccounts|sendTransaction|sign|sendRawTransaction)|personal_sign|serviceWorker\s*\.\s*register\b/i.test(String(bytes)))
    throw Error('Unexpected public operation in '+name);
}
