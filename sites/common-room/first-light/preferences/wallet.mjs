import {bundle,patch,source} from './tools.mjs';
import {lesson} from './lesson.mjs';

// Keep the original action list and amount calculations. Only copy scalar
// values into each receipt, never references to mutable accounts.
export const practice=js=>patch(js,[
  ['    const prior=cash.get(actor);',
   '    const prior=cash.get(actor),debitFrom=pool&&who?who.liquid+dist.pending(who):null;'],
  ['    journal.push({pos:journal.length+1,kind,actor,name,epoch,amount:delta,total,direct,pool,',
   `    const post=kind==='like'||kind==='recaw'?posts[input[0]-1]:null;
    const pendingNow=dist.pending(who);
    journal.push({pos:journal.length+1,kind,actor,name,epoch,amount:delta,total,direct,pool,
      debitFrom,writer:post?.writer??null,writerPeriod:post?.epoch??null,postId:post?.id??null,
      recipientOwner:recipient?.owner??null,recipientPeriod:recipient?.epoch??null,
      period:who.epoch,stake:who.stake,earnedDirect:who.direct,pending:pendingNow,
      earnedStake:who.realized+pendingNow,`],
  ['wallet:cash.get(actor),credit:who.liquid+dist.pending(who)','wallet:cash.get(actor),credit:who.liquid+pendingNow']
]);

export const wallet=js=>patch(js,[
  ['function home(result=\'\'){',lesson.toString()+'\n'+source('tour.js')+"\nfunction home(result=''){"],
  ["  s.append(row(t('globe.walletOwn'),who(item.actor)));",
   `  // Action fees are debited from the name. Personal funds stay separate.
  if(item.pool)s.append(row(t('globe.nameOwn'),handle(item.name)+' · '+who(item.actor)));
  else s.append(row(t('globe.walletOwn'),who(item.actor)));`],
  ["  to(note,grid,trail,actionsBar,about);",
   "  to(note,button(captionFor('seeExample'),()=>tour(),'tour','coin-demo'),grid,trail,actionsBar,about);"],
  ['function showReceipt(item){',bundle({period:0,paid:1,pending:2,endHolder:7,move:8,seeExample:9})+'\n'+source('receipt.js')],
  ["label(item.kind)+' · @'+item.name);","label(item.kind)+' · '+handle(item.name));"],
  ["label(item.kind)+' · @'+item.name+","label(item.kind)+' · '+handle(item.name)+"],
  ["label('publish')+' · @'+selected","label('publish')+' · '+handle(selected)"],
  ["'@'+p.name+'   ·   #'","handle(p.name)+'   ·   #'"],
  ["who(actor):'@'+selected","who(actor):handle(selected)"],
  ["a=>'@'+a.name","a=>handle(a.name)"],
  ['  if(item.kind===\'transfer\')s.append(row(t(\'transferTo\'),who(item.owner)));',
   `  if(item.kind==='transfer')s.append(row(captionFor('move'),change(who(item.actor),who(item.owner))),
    row(captionFor('period'),change(ordinal(item.epoch),ordinal(item.period))));`],
  ["  if(item.recipient)s.append(row(t('fees.creators'),'@'+item.recipient));",
   "  if(item.recipient)s.append(payment(item,view,example));"],
  ["if(item.pool)s.append(row(t('fees.creators'),amount(item.direct)),row(t('fees.stakers'),amount(item.pool)));",
   `if(item.pool)s.append(row(t('fees.stakers'),amount(item.pool)));`],
  ["s.append(row(who(item.actor),amount(item.wallet)),row(t('globe.creditLine'),amount(item.credit)));",
   `if(!item.pool)s.append(row(who(item.actor),amount(item.wallet)));
  if(item.kind==='transfer')s.append(handoff(item,before));
  else if(!item.pool)s.append(row(handle(item.name)+' · '+t('globe.creditLine'),amount(item.credit)));`],
  ["row(t('currentOwner'),who(account.owner)),row(t('available'),amount(account.credit))",
   "row(t('currentOwner'),who(account.owner)),row(captionFor('period'),ordinal(account.epoch)),row(t('available'),amount(account.credit)),row(captionFor('pending'),amount(account.pending))"],
  ["safety.textContent=t('fake');","safety.textContent=t('fake')+' '+t('globe.off');"],
  ["  s.append(row(t('cost'),amount(item.total)));",
   `  s.append(row(t('cost'),amount(item.total)));
  if(item.pool)s.append(row(handle(item.name),change(amount(item.debitFrom),amount(item.credit))));`],
  ["s.append(showReceipt(item));","s.append(showReceipt(item,preview,item.kind==='transfer'?find(item.name):null));"],
  ["s.append(el('h4','',t('globe.what')),balances(find(item.name)),el('p','coin-help',t('globe.whatText')));",
   "s.append(el('p','coin-help',t('globe.whatText')));"]
]);
