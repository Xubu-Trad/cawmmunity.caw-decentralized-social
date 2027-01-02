// The tour replays its own example on demand. It cannot append to, import
// into, reset, or export the visitor's disposable action list.
function tour(step=0){
  const list=lesson(M.unit),stops=[9,10,14,16,17];
  const prefix=list.slice(0,stops[step]);
  const then=M.replay(prefix),final=M.replay(list);
  const event=then.journal.at(-1),held=then.accounts.find(a=>a.name==='lark');
  const prior=M.replay(prefix.slice(0,-1)).accounts.find(a=>a.name==='lark');
  const s=el('section','coin-form coin-tour');
  const title=el('h3','',t('globe.example')+' · '+handle('lark'));
  title.tabIndex=-1;
  const nav=el('div','coin-actions coin-stops');nav.setAttribute('role','group');
  nav.setAttribute('aria-label',captionFor('seeExample'));
  stops.forEach((pos,i)=>{
    const e=final.journal[pos-1];
    const b=button((i+1)+' · '+label(e.kind)+(e.kind==='transfer'?' → '+who(e.owner):''),
      ()=>tour(i),'step-'+i);
    if(i===step)b.setAttribute('aria-current','step');
    nav.append(b);
  });
  const back=button(t('back'),()=>{
    home();box.querySelector('[data-do="tour"]')?.focus();
  },'tour-back');
  s.append(title,el('p','coin-help',t('globe.testNote')),nav);
  if(event.kind!=='transfer'){
    const profile=el('section','coin-account');
    profile.append(el('h4','',handle('lark')+' · #'+event.pos),
      row(t('term.owner'),who(held.owner)+' · '+periodText(held.epoch)),
      row(t('available'),change(amount(prior.credit),amount(held.credit))),
      row(t('staked'),amount(held.stake)),
      row(captionFor('pending'),amount(held.pending)),
      row(t('globe.earningsDirect'),amount(held.direct)),
      row(t('globe.earningsStake'),amount(held.rewards)));
    s.append(profile);
  }
  s.append(showReceipt(event,final,prior,true),el('p','coin-help',t('globe.whatText')),buttonBar(back));
  to(s);title.focus();
}
