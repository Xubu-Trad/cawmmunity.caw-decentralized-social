// Use directional isolation for movement even when surrounding labels read RTL.
const handle=name=>document.documentElement.dir==='rtl'?'\u2066@'+name+'\u2069':'@'+name;
const change=(from,to)=>'\u2066'+from+' → '+to+'\u2069';
const ordinal=n=>ui.language==='ja'?'第'+n+'期':String(n);
const periodText=n=>ui.language==='ja'?ordinal(n):captionFor('period')+'\u00a0'+n;
function payment(item,view,example){
  const next=view.accounts.find(x=>x.name===item.recipient);
  const block=el('section','coin-attribution');
  const period=(owner,n)=>who(owner)+' · '+periodText(n);
  block.append(el('h5','',t('edition.split')+(item.postId?' · #'+item.postId:'')));
  if(item.writer)block.append(row(t('term.author'),period(item.writer,item.writerPeriod)));
  block.append(row(t('edition.personal'),handle(item.recipient)+' · '+amount(item.direct)),
    row(captionFor('paid'),period(item.recipientOwner,item.recipientPeriod)),
    row(example?captionFor('endHolder'):t('currentOwner'),period(next.owner,next.epoch)));
  return block;
}
function handoff(item,before){
  const block=el('section','coin-handoff');
  block.append(el('h5','',t('globe.what')+' · '+handle(item.name)));
  // The available figure already includes pending rewards. Never sum the
  // lifetime columns into it. A historical receipt has no live "before".
  function line(key,value,old){
    block.append(row(key,before?change(amount(old),amount(value)):amount(value)));
  }
  line(t('available'),item.credit,before?.credit);
  line(captionFor('pending'),item.pending,before?.pending);
  line(t('staked'),item.stake,before?.stake);
  line(t('globe.earningsDirect'),item.earnedDirect,before?.direct);
  line(t('globe.earningsStake'),item.earnedStake,before?.rewards);
  return block;
}
function showReceipt(item,view=state,before=null,example=false){
