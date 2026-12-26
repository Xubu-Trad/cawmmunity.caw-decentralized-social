// A static, offline receipt viewer. Only accepts an exact reviewed attempt
// and the entire trial log, or explicitly uses the pinned examples.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {styles,html,metric,atom,account} from './inclusion-view.mjs';
import {loadReport} from './interruption.mjs';

const stories={
  'no-arrival':['Two empty answers','Silence, then a hash. No receipt came back. The result stays open even after expiry.'],
  direct:['Local route around both services','The first carrier refused. The second supplied a hash and no bytes. The offline test executor read the reviewed packet directly from the retained archive.'],
  'other-first':['The replacement arrived first','Both replies were lost. The copy from the replacement was included first. The same envelope reached the executor twice.'],
  'at-deadline':['First copy at the deadline','The first reply was lost and the second service returned a hash without delivering. The pending copy arrived at the exclusive deadline.'],
  late:['Replacement included too late','The first service stayed silent. The second relayed in time but inclusion came one second after expiry.'],
  'too-late-to-start':['No new route after expiry','After a refusal and a hash, a fresh attempt was refused at the deadline. An earlier receipt could still be missing.']
};
const extra=`
:root{--acid:#7cf6a9;--muted:#bbcec1;--ice:#f0f8f2}
body{background:radial-gradient(100% 100% at 6% 0,#102920 0,transparent 46%),#050a0c;padding:clamp(1rem,3.6vw,3rem);color:var(--ice);overflow-wrap:anywhere}
main{max-width:68rem;margin:auto}
h1{font:500 clamp(2rem,5.4vw,3.4rem)/1.08 Georgia,serif;letter-spacing:-.03em;margin:.55rem 0}
h2{font-size:1.22rem;line-height:1.3;margin-top:1.75rem}
h3{margin-block:0 .65rem;color:var(--acid)}
em{font-family:ui-monospace,monospace;font-size:.82rem;color:#daffe4;letter-spacing:.075em;font-style:normal}
p{line-height:1.55;color:var(--muted)}
.terms{border-top:1px solid #397853;border-bottom:1px solid #316643;margin-top:1.6rem;padding-bottom:1.2rem}
.terms dl,.split{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(13rem,100%),1fr));gap:.1rem 1.05rem}
dd{font-size:.93rem}dt{color:#b0c7bc}
.path{padding:.25rem 0}
.path>summary{font-size:1.06rem;line-height:1.5;min-height:48px}
.path[open]>summary{border-bottom:1px solid #346e54}
.path strong{color:var(--acid)}
.path strong.warn{color:#ffdb9d}
.outcome{margin:.8rem 0;padding:.5rem 1rem 1rem;background:#060d0dcc;border-radius:.45rem;border:1px solid #274d3c}
details{min-width:0}section{padding:.94rem}
@media (max-width:32rem){body{padding:.95rem}.grid{grid-template-columns:minmax(0,1fr)}.path{padding:.1rem .72rem}.terms dl,.split{grid-template-columns:repeat(2,minmax(0,1fr))}
.terms dl>div:nth-child(9),.terms dl>div:nth-child(10),.split>div:nth-child(6){grid-column:1/-1}
.terms dl>div:nth-child(10) dd{font-size:.84rem}
}
@media(max-width:23rem){.terms dl,.split{grid-template-columns:minmax(0,1fr)}}

`;
function panel(row){
  const [title,caption]=stories[row.case],r=row.receipt,s=row.review.scope;
  const state=!r?'Unknown':r.Outcome==='SETTLED'?'Settled locally':'Reverted locally';
  const color=r&&r.Outcome==='SETTLED'?'':'warn';
  let text='<details class="path" data-case="'+row.case+'"'+(row.case==='direct'?' open':'')+'>'+
    '<summary>'+title+' · <strong class="'+color+'">'+state+'</strong></summary>'+
    '<p>'+caption+'</p><div class="outcome"><dl class="split">'+
    metric('First service',row.signal)+metric('After restart',row.reply)+
    metric('Without receipt','Unknown')+metric('Inclusion time',r?.At??null)+
    metric('CAW charged',r?atom(r.Charge):null)+metric('Native gas paid · wei',r?.NativeWei??null)+
    metric('Gas units',r?.Gas??null)+metric('Repeated envelope',r?'Rejected at nonce':null)+'</dl></div>';
  if(!r)return text+'<p class="warn">No receipt to compare. Actual credits, payer cost and resulting balances are unknown. Do not infer a refund.</p></details>';
  if(row.policy==='REVIEW_AGAIN')text+='<p class="warn">A new review was required. The test forced inclusion to measure the cost. This is never permission to retry.</p>';
  text+=account({scope:s,afterPrefix:r.After,creditedAtoms:[r.ID2,r.ID3],chargedAtoms:r.Charge,remainderAtoms:r.Dust});
  text+='<details><summary>Net effect by holder and payer</summary>';
  for(const w of row.impact.wallets){
    text+='<dl>'+metric(w.networkPayer?'Gas payer':'Holder',w.address)+
      metric('Names in this trial',w.names.join(', ')||'None')+metric('CAW change · base units',w.localTokenChange)+
      metric('Native fee · wei',w.networkWeiPaid)+'</dl>';
  }
  return text+'</details></details>';
}
export function receiptPage(report,number,first){
  const {rows,summary}=report;
  const chosen=rows.filter(row=>String(row.index)===number&&row.first===first);
  assert(['node','go'].includes(first)&&chosen.length===6);
  assert.deepEqual(chosen.map(row=>row.case),Object.keys(stories));
  const q=chosen[0].review,s=q.scope,t=s.terms;
  for(const r of chosen)assert.deepEqual(r.review,q);
  const css=styles+extra,pin=createHash('sha256').update(css).digest('base64');
  const info=summary.matchedRows===168?'Full local report matched':'Examples from earlier readings';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; style-src \'sha256-'+pin+'\'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">'+
    '<title>After a lost reply · Community.CAW</title><style>'+css+'</style></head><body><main>'+
    '<em>COMMUNITY.CAW　/　LOCAL REHEARSAL '+number+'</em><h1>Did my post get through?</h1>'+
    '<p>'+info+' · '+(first==='node'?'Node → Go':'Go → Node')+' · '+html(s.kind)+' wallet</p>'+
    '<strong class="warn">One archived request. Six separate outcomes. No real funds.</strong>'+
    '<div class="terms"><dl>'+metric('Action',t.Action)+metric('Text',t.Text)+
    metric('Scope',s.scope)+metric('Quoted CAW',atom(s.quoted.atoms))+
    metric('Valid from · Unix seconds',t.ValidAfter)+metric('Deadline · exclusive',t.Deadline)+
    metric('Holder period',t.OwnerEpoch)+metric('Action nonce',t.ActionNonce)+
    metric('Maximum network fee · wei',q.primary.capWei)+metric('Gas payer',q.primary.payer)+'</dl></div>'+
    '<details><summary>Recipients and exact terms before delivery</summary>'+
    '<dl>'+metric('Chain',s.chain)+metric('Program',s.target)+metric('Name 1 holder',s.existing.Owners[0])+
    s.quoted.recipients.map(v=>metric('Name '+v.nameId+' · quoted CAW',atom(v.atoms))+metric('Recipient',v.holder)+
      metric('Holder period',v.period)).join('')+metric('Remainder · base units',s.quoted.dust)+
    metric('Pool commitment',t.PoolCommitment)+metric('Call digest',s.calldata)+
    metric('Envelope',q.transaction)+metric('Held review',q.review)+'</dl></details>'+
    '<h2>After the interruption</h2><p>Only a checked local receipt can fill in the amounts below. A hash alone leaves the cost unknown. A reverted post can still cost gas.</p>'+
    chosen.map(panel).join('')+
    '<footer>These cases start separately from the same state. Never add them together. One historical gas input remains unresolved. This trial cannot establish wallet permission, independent carriers or finality.</footer></main></body></html>';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,5);
    process.stdout.write(receiptPage(loadReport(process.argv[2]),process.argv[3],process.argv[4]));
  }catch{
    console.error('INCOMPLETE. Supply a complete local report or -, the archived attempt number and node or go.');
    process.exitCode=2;
  }
}
