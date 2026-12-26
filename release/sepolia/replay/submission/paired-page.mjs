// Render only the checked result of reconcileCopies. No script, form,
// tracking, URL or wallet action, including on conflict.
import {createHash} from 'node:crypto';
import {styles,metric,html,atom,payer,account} from './inclusion-view.mjs';

const labels={
  CONFLICT:['The records disagree','No balance or receipt has been chosen. Keep both copies and investigate the difference.'],
  NO_RECEIPT:['No receipt yet','An identifier or a timeout cannot tell you whether the post landed.'],
  MISSING_EARLIER_RECEIPT:['The earlier receipt is missing','The later gas charge is visible. The account after the gap is unknown.'],
  MISSING_OTHER_COST:['One gas bill is missing','A post was recorded. The total cost of trying both payers remains unknown.'],
  COMPLETE_LOCAL_RECORD:['Both records checked','These effects come from archived local trials. They do not establish current authority or public finality.']
};
const css=styles+'bdi,dd{overflow-wrap:anywhere}strong{font-variant-numeric:tabular-nums}'+
  'header{margin-bottom:1.5rem}section p:last-child{margin-bottom:0}'+
  'h1{font-size:clamp(2.05rem,5vw,3.9rem);letter-spacing:-.025em}'+
  'summary{min-height:48px}summary:focus-visible{outline-offset:4px}'+
  '@media(max-width:440px){section,details{padding-inline:.8rem}}';
const csp="default-src 'none';form-action 'none';base-uri 'none';style-src 'sha256-"+
  createHash('sha256').update(css).digest('base64')+"'";
const transport=p=>p.via===null?'No service response':(p.via==='first'?'First service':'Replacement')+
  ' · '+(p.result==='hash'?'identifier only':p.result);

export function pairedPage({decision,review:q,inputs,duplicateCopy,screen:s}){
  const {terms:t,quoted,existing}=q.scope;
  const [heading,detail]=labels[decision];
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Two receipt records · CAW</title><style>'+css+'</style></head><body><main>'+
    '<header><small>CAW / OFFLINE REHEARSAL · TEST AMOUNTS</small><h1>'+html(heading)+'</h1>'+
    '<p>'+html(detail)+'</p><p class="warn">Status only. Do not send the post again.</p></header>'+
    '<div class="grid">'+inputs.map((p,i)=>'<section><h3>Record '+(i+1)+'</h3><dl>'+
      metric('Last service contact',transport(p))+metric('Receipt observations',p.seen.length)+
      metric('Before comparison',p.status)+'</dl></section>').join('')+'</div>'+
    (duplicateCopy?'<p class="warn">These are the same record. A repeat adds no evidence.</p>':'')+
    (s?'<h2>What happened</h2><section><strong>'+html(s.status==='LOCAL_SETTLEMENT'?'Posted locally':
      s.status==='LOCAL_REVERT'?'Reverted locally':'Outcome unknown')+'</strong><dl>'+
      metric('Debit · trial CAW',atom(s.chargedAtoms))+metric('Total gas paid · test wei',s.totalGasWei)+
      metric('Observed gas paid so far · test wei',s.measuredGasWei)+
      metric('Application deadline reached',s.deadlineReached?'Yes':'No')+'</dl></section>'+
      s.checks.map(payer).join('')+(s.complete?account(s):''):'')+
    '<h2>Original review</h2><section><h3>'+html(t.Text)+'</h3><dl>'+
    metric('Scope',q.scope.scope)+metric('Action',t.Action)+metric('Account kind',q.scope.kind)+
    metric('Local chain',q.scope.chain)+metric('Application',q.scope.target)+
    metric('Holder at review',existing.Owners[0])+metric('Ownership period requested',t.OwnerEpoch)+
    metric('Counter requested',t.ActionNonce)+metric('Valid from · seconds',t.ValidAfter)+
    metric('Deadline · exclusive, seconds',t.Deadline)+metric('Quoted debit · trial CAW',atom(quoted.atoms))+
    metric('Selected gas payer',q.primary.payer)+metric('Gas ceiling · test wei',q.primary.capWei)+
    metric('Transaction',q.transaction)+metric('Review',q.review)+'</dl></section>'+
    '<h2>Who would receive it?</h2><div class="grid">'+quoted.recipients.map(r=>'<section>'+
      '<h3>Name '+r.nameId+'</h3><dl>'+metric('Quoted credit · trial CAW',atom(r.atoms))+
      metric('Holder',r.holder)+metric('Ownership period',r.period)+'</dl>'+
      (r.alsoHoldsChargedName?'<p class="warn">This holder also controls the charged name.</p>':'')+'</section>').join('')+
    '</div><p>Quoted indivisible remainder · '+html(quoted.dust)+' base units.</p>'+
    '<footer>Each gas payer requires a separate decision. A failed attempt can still cost gas. '+
    'No wallet connection, signing or transaction is available. Operator independence remains unverified.</footer></main></body></html>';
}
