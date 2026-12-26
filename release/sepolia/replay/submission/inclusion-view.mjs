// Local data, static output. No wallet, script, server or external asset.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {practice} from './inclusion.mjs';

export const html=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const text=x=>x===null?'Unknown':html(x);
export const atom=x=>{
  if(x===null)return 'Unknown';
  const raw=String(x).padStart(19,'0');
  return html(raw.slice(0,-18)+(raw.slice(-18)==='0'.repeat(18)?'':'.'+raw.slice(-18)));
};
export const metric=(title,v)=>'<div><dt>'+html(title)+'</dt><dd>'+text(v)+'</dd></div>';
const label=t=>({'LOCAL_REVERT':'Reverted locally','LOCAL_SETTLEMENT':'Posted locally','UNKNOWN':'Still unknown'})[t];
export function phase(title,s){
  return '<section><h3>'+html(title)+'</h3><strong class="'+(s.complete?'':'warn')+'">'+label(s.status)+'</strong>'+
    '<dl>'+metric('Measured receipts',s.measuredPrefix+' of '+s.checks.length)+
    metric('Post debit · trial CAW',atom(s.chargedAtoms))+metric('All payers · test wei',s.totalGasWei)+
    s.checks.map((p,i)=>metric('Payer '+(i+1)+' · test wei',p.paidWei)).join('')+'</dl>'+
    (s.missingEarlierRecord?'<p>Earlier record missing. No later balance is applied across the gap.</p>':'')+
    (!s.complete?'<p>Do not send again. A receipt may arrive late.</p>':'')+'</section>';
}
export function payer(p,i){
  return '<details><summary>Payer '+(i+1)+' · '+html(p.outcome)+' · '+text(p.gas)+' gas</summary><dl>'+
    metric('Native payer',p.payer)+metric('Maximum · test wei',p.capWei)+metric('Charged · test wei',p.paidWei)+
    metric('Native nonce',p.nativeNonce)+metric('Transaction',p.transaction)+
    metric('Local inclusion time',p.includedAt)+'</dl></details>';
}
export function account(s){
  const q=s.scope,start=q.existing,end=s.afterPrefix;
  const rows=start.Credits.map((x,i)=>{
    const r=q.quoted.recipients[i-1];
    return '<section><h3>Name '+(i+1)+(r?' · recipient':' · charged')+'</h3>'+
      (r?.alsoHoldsChargedName?'<p class="warn">The same holder controls name 1.</p>':'')+
      '<dl>'+metric('Holder at action',start.Owners[i])+metric('Ownership period',start.Epochs[i])+
      metric('Stake',atom(start.Stakes[i]))+metric('Credit before',atom(x))+
      metric(r?'Quoted credit':'Quoted charge',atom(r?.atoms??q.quoted.atoms))+
      metric(r?'Measured credit':'Measured charge',atom(r?s.creditedAtoms[i-1]:s.chargedAtoms))+
      metric('Credit after',atom(end.Credits[i]))+metric('Action counter',start.Nonces[i]+' → '+end.Nonces[i])+'</dl></section>';
  });
  return '<h2>Where the trial CAW went</h2><div class="grid">'+rows.join('')+'</div>'+
    '<p>Base units left over · '+text(s.remainderAtoms)+' &nbsp; / &nbsp; Posts · '+text(start.Messages)+' → '+text(end.Messages)+'</p>';
}

export function render(client,id){
  const initial=client.begin(id),q=initial.screen.scope,t=q.terms;
  const dual=q.payers.length===2;
  const notice=(s,i,via,kind)=>client.hear(s.record,s.held,s.screen.clock,q.payers[i].transaction,via,kind);
  const restore=x=>client.inspect(JSON.parse(JSON.stringify(x.record)),x.held);
  // Time of checking can be much later than the measured inclusion time.
  const see=(s,i)=>client.reconcile(s.record,s.held,t.Deadline+2,id,q.payers[i].transaction);
  const a=restore(notice(notice(initial,0,'first','silence'),0,'replacement','hash'));
  const winner=id==='race/alternate'?1:0;
  const first=restore(see(a,winner));
  const last=dual?restore(see(first,1-winner)):first;
  const s=last.screen;
  const context=dual?'Two payers carried one call. Both spent gas. Only one changed the book.':
    'These are replays of a local wallet test. The time of the receipt decides which side of the deadline applies.';
  const note=dual?'The replacement checks the same first envelope. The second payer is a separate spending decision. Both can pay gas.':
    'Repeating the identical envelope in this fixture produced no second receipt. That result cannot guarantee delivery.';
  const clocks=phase('01 · Hash returned',a.screen)+
    (dual?phase('02 · First receipt',first.screen):'')+
    phase((dual?'03':'02')+' · All receipts',s);
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Did the post land? · CAW</title>'+
    '<style>'+styles+'</style><main><header><small>CAW &nbsp; / &nbsp; DELIVERY RECORD &nbsp; / &nbsp; LOCAL ONLY</small>'+
    '<h1>Did the post land?</h1><p>'+context+'</p><p class="warn">Practice data only. No live funds, signing or finality.</p></header>'+
    '<h2>“'+html(t.Text)+'”</h2><p>'+html(t.Action)+' · '+html(q.kind)+' · '+html(id)+'</p>'+
    '<p>Signed scope · name 1, period '+text(t.OwnerEpoch)+', counter '+text(t.ActionNonce)+
    '. Valid from '+text(t.ValidAfter)+' up to, excluding, '+text(t.Deadline)+' in local chain seconds.</p>'+
    '<div class="grid">'+clocks+'</div><p>'+note+'</p>'+
    '<h2>Who paid for delivery?</h2>'+s.checks.map(payer).join('')+account(s)+
    '<details><summary>Inspect the review and result</summary><dl>'+metric('Scenario',s.observation)+
    metric('Delivery check',s.policy)+metric('Local chain',q.chain)+metric('Target',q.target)+
    metric('Call digest',q.calldata)+metric('Pool commitment',t.PoolCommitment)+metric('Source archive SHA-256',q.archive)+
    metric('Held record digest',last.held)+'</dl><pre>'+html(JSON.stringify({before:q.existing,after:s.afterPrefix,
      nativeBefore:q.nativeBefore,nativeAfter:s.nativeAfterPrefix},null,2))+'</pre></details>'+
    '<footer>Simulated interruption. The records come from local measurements of two synthetic archives. '+
    'The first wallet setup still has a gas mismatch, 36,800 recorded versus 46,000 with an empty opening. '+
    'These trials cannot establish network inclusion, independent custody or a community decision.</footer>'+
    '</main></html>\n';
}
export const styles=':root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#050a0c;color:#f3f7f3;font:16px/1.5 system-ui,sans-serif}main{max-width:66rem;padding:clamp(1rem,4vw,3rem);margin:auto;overflow-wrap:anywhere}header{padding-block:2rem 1rem;border-block:1px solid #337555}h1,h2{font-family:Georgia,serif;font-weight:500;line-height:1.1}h1{margin:1rem 0;font-size:clamp(2.4rem,7vw,4.8rem)}h2{font-size:1.75rem;margin:2rem 0 .8rem}h3,small,strong{color:#39ff77}h3{margin:0 0 .8rem;font-weight:600}small{letter-spacing:.1em}.warn{color:#ffd386}p{max-width:65ch}section,details{padding:1rem 1.2rem;background:linear-gradient(135deg,#0b221b,#090e11);border:1px solid #246844;border-radius:.65rem}section{box-shadow:0 0 12px #39ff7709}.grid{display:grid;gap:.9rem;grid-template-columns:repeat(auto-fit,minmax(min(16rem,100%),1fr))}dl{margin:0}dt,footer{color:#afc8c1;font-size:.9rem}dt{margin-top:1rem}dd{margin:0;font:1rem/1.45 ui-monospace,monospace}details{margin-block:.6rem;padding-block:0}summary{padding-block:1rem;color:#a6ffcb;cursor:pointer}summary:hover{color:white}summary:focus-visible{outline:2px solid #39ff77}details[open]{padding-bottom:1rem}footer{margin-top:2rem}pre{font-size:.92rem;white-space:pre-wrap}';
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const client=practice(name=>readFileSync(new URL('./'+name,import.meta.url)));
    if(process.argv.length!==3)throw Error();
    if(process.argv[2]==='list')console.log(client.trials.join('\n'));
    else process.stdout.write(render(client,process.argv[2]));
  }catch{console.error('INCOMPLETE. Check the trial ID and original four measurement files.');process.exitCode=2}
}
