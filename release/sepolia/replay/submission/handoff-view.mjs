// Static offline branching review of one already archived envelope.
// No external assets, executable content, user inputs or live requests.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {evidence} from './inclusion-rows.mjs';
import {handoff} from './handoff.mjs';
import {phase,metric,payer,account,atom,html,styles} from './inclusion-view.mjs';

const css=styles+
  'h1{font-size:clamp(2rem,5vw,3.6rem);line-height:1.12;letter-spacing:-.025em}'+
  '.rail{border-inline-start:2px solid #39ff77;padding-inline-start:1.2rem}'+
  'details[open]>summary{border-bottom:1px solid #246844;margin-bottom:.75rem}'+
  'details.case{margin:1rem 0}summary{min-height:48px}bdi{overflow-wrap:anywhere}'+
  '.rail dd{font-variant-numeric:tabular-nums}p{max-width:76ch}'+
  '@media(max-width:490px){details.case{padding-inline:.58rem}section{padding:.8rem}h2{font-size:1.2rem}}';
const csp="default-src 'none';base-uri 'none';form-action 'none';style-src 'sha256-"+
  createHash('sha256').update(css).digest('base64')+"'";
const title=x=>({
  original:'Recorded time',deadline:'At the exact deadline','deadline-minus-one':'One second before',
  'deadline-plus-one':'One second after'
})[x];
const recipient=r=>'<section><h3>Name '+r.nameId+' · recipient</h3>'+
  (r.alsoHoldsChargedName?'<p class="warn">Also holds the charged name</p>':'')+
  '<dl>'+metric('Credit if posted · CAW',atom(r.atoms))+metric('Holder',r.holder)+
  metric('Ownership period',r.period)+'</dl></section>';
const restore=(client,state,now)=>client.inspect(JSON.parse(JSON.stringify(state.record)),state.held,now);

export function variants(read){
  const rows=evidence(read),client=handoff(read),menu=new Map();
  for(const [branch,item] of rows){
    for(const [i,p] of item.scope.payers.entries()){
      const name=branch.startsWith('race/')?'race-payer-'+(i+1):branch.split('/').slice(0,2).join('/');
      if(!menu.has(name))menu.set(name,{tx:p.transaction,traces:[]});
      const choice=menu.get(name);
      assert.equal(choice.tx,p.transaction);
      choice.traces.push({branch,item});
    }
  }
  function show(name){
    assert(menu.has(name),'unknown fixed review');
    const {tx,traces}=menu.get(name);
    const review=client.review(tx),{scope:q,primary,standby}=review;
    const t=q.terms,when=t.Deadline+2;
    const first=client.query(client.start(tx),review,review.earliest,'first','silence');
    const again=client.query(restore(client,first,review.earliest),review,review.earliest,'other','hash');
    const pending=restore(client,again,when);
    const test=({branch,item})=>{
      const order=item.rows.length===2?[1,0]:[0];
      const heading=order.length===2?
        (item.rows[0].transaction===tx?'Selected payer landed first':'Other payer landed first'):
        title(item.observation);
      let step=pending,gap='';
      for(const i of order){
        step=restore(client,client.reopen(step,when,branch,i),when);
        if(i===1)gap=phase('Later receipt arrives first',step.screen);
      }
      const s=step.screen;
      assert(s.complete&&s.recheckOnly&&!s.approval);
      const winner=s.checks.find(p=>p.outcome==='SETTLED');
      const note=outcomeNote(s,winner);
      return '<details class="case" name="path"><summary>'+html(heading)+' · block time '+
        item.rows[0].at+'</summary>'+gap+'<p>'+note+'</p>'+phase('Local comparison complete',s)+
        '<h3>Selected request</h3><dl>'+metric('Selected payer result',s.selected.outcome)+
        metric('Selected cost · test wei',s.selected.paidWei)+metric('Selected gas',s.selected.gas)+
        metric('Local inclusion',s.selected.includedAt)+'</dl>'+s.checks.map(payer).join('')+
        account(s)+'<details><summary>Exact resulting ledger</summary><pre>'+
        html(JSON.stringify({application:s.afterPrefix,native:s.nativeAfterPrefix},null,2))+
        '</pre></details></details>';
    };
    return '<!doctype html><html lang="en"><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
      '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<title>One request, two services · CAW</title><style>'+css+'</style><main><header>'+
      '<small>CAW &nbsp; / &nbsp; DELIVERY REVIEW &nbsp; / &nbsp; LOCAL ONLY</small>'+
      '<h1>One request, two services</h1><p>“'+html(t.Text)+'”</p>'+
      '<p class="warn">Archived practice only. No signatures, network activity or real CAW.</p></header>'+
      '<h2>Review before any reply</h2><p>'+html(q.scope)+' · '+html(q.kind)+'</p>'+
      '<div class="grid"><section><h3>Name 1 · charged</h3><dl>'+
      metric('Cost if posted · CAW',atom(q.quoted.atoms))+metric('Holder',q.existing.Owners[0])+
      metric('Period · request / ledger',t.OwnerEpoch+' / '+q.existing.Epochs[0])+
      metric('Counter · request / ledger',t.ActionNonce+' / '+q.existing.Nonces[0])+
      '</dl></section>'+q.quoted.recipients.map(recipient).join('')+'</div>'+
      '<p>Remaining base units if posted · '+html(q.quoted.dust)+'. Trial allocation only.</p>'+
      (first.screen.observedDifferences.length?'<p class="warn">Review again. The request and opening record differ.</p>':'')+
      '<dl class="rail">'+metric('Action',t.Action)+metric('Valid from',t.ValidAfter)+
      metric('Expires before this second',t.Deadline)+metric('Selected gas payer',primary.payer)+
      metric('Maximum network cost · test wei',primary.capWei)+metric('Exact transaction',tx)+'</dl>'+
      '<details><summary>Check the network, contract and scope</summary><dl>'+
      metric('Local chain',q.chain)+metric('Target',q.target)+metric('Call digest',q.calldata)+
      metric('Pool fingerprint',t.PoolCommitment)+metric('Request digest',review.review)+
      metric('Archive fingerprint',q.archive)+'</dl></details>'+
      (standby.length?'<p class="warn">A second payer appears in this comparison. The replacement service never changes the selected payer. Both transactions can cost gas.</p>':'')+
      '<h2>The first service goes quiet</h2><p>The second service returns the expected hash. Both checks used the exact transaction above. A hash cannot show inclusion. Do not retry from this screen.</p>'+
      '<div class="grid">'+phase('01 · Silence',first.screen)+phase('02 · Hash returned',again.screen)+
      phase('03 · Deadline passed',pending.screen)+'</div>'+
      '<h2>What could the missing records show?</h2><p>Open one outcome at a time. These mutually exclusive local trials share the same unanswered request. Never add their costs together.</p>'+
      traces.map(test).join('')+
      '<footer>Authority and current ownership require fresh checks. The earlier delegation setup still differs by 9,200 gas. This local exercise cannot establish public finality, delivery or release approval.</footer></main></html>\n';
  }
  return {names:[...menu.keys()],show};
}
function outcomeNote(state,winner){
  if(!winner)return 'No post and no trial debit. Inclusion still cost the payer gas.';
  if(state.checks.length===1)return 'The receipt arrived after expiry. The post was included before the deadline.';
  return state.selected.outcome==='SETTLED'?
    'The selected request changed the book. Both payers spent gas.':
    'The selected request reverted. A separate payer got the post through. Both spent gas.';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const v=variants(n=>readFileSync(new URL('./'+n,import.meta.url)));
    assert.equal(process.argv.length,3);
    if(process.argv[2]==='list')console.log(v.names.join('\n'));
    else process.stdout.write(v.show(process.argv[2]));
  }catch{console.error('INCOMPLETE. Use an exact review ID and the four measured fixture files.');process.exitCode=2}
}
