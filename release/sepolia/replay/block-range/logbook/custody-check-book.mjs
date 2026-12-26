// Reconcile a private restore-alone output before receiving any peer answer.
// This checks the reader's projection. It never replaces proof verification.
import {need} from '../state/trie.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const addr=v=>typeof v==='string'&&/^0x[0-9a-f]{40}$/.test(v);
const id=v=>typeof v==='string'&&/^0x[0-9a-f]{64}$/.test(v);
const zero='0x'+'0'.repeat(40);
function units(v){
  need(typeof v==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(v),'unsigned units');
  const n=BigInt(v);
  need(n<(1n<<256n),'units range');
  return n;
}
const sum=(a,f)=>a.reduce((s,v)=>s+units(f(v)),0n);
const order=(x,y)=>x.height-y.height||x.receiptIndex-y.receiptIndex;
const latest=a=>a.slice().reverse();
const components=['Credit','Stake','Direct','Rewards','Pending'];

export function transferred(book){
  const {through,scope,accounts,transfers,posts,pool,checkedStorageHeights,holders}=book;
  const sample=through===12,at=sample?12:20;
  need(sample?scope==='INVENTED_PATHS_CONTROL':through===170&&
    ['LOCAL_PROSPECTIVE_PATHS','LOCAL_RETAINED_ZERO_ONLY','DERIVED_PRACTICE_ONLY'].includes(scope),'known profile');
  need(book.privateOutput===true&&book.offlineReconstructionOnly===true,'standalone book');
  for(const field of ['priorHolderAgreementRequired','peerChecked','preOutageCustodyProved',
    'allHeightsStorageChecked','walletNonceRecovered','transactionReplay','transactionAssociation',
    'publicFinality','initialTrustEstablished','independentCustody','signingAuthorityRecovered'])
    need(book[field]===false,'scope changed');
  need(same(checkedStorageHeights,sample?[11,12]:[97,170])&&book.allViewsReplayed===through-4&&
    book.receiptCount===(sample?17:29)&&book.failedReceipts===(sample?1:2),'receipt coverage');
  need(accounts.length===2&&transfers.length===3&&posts.length===(sample?2:3),'trial size');
  const {handoff:h}=book;
  need(h.fromHeight===at-1&&h.toHeight===at&&h.holderChanged===true&&h.epochAdvanced===true&&
    h.positiveComponentsPreserved===true&&h.priorWriterAndPostHeightPreserved===true,'transfer summary');
  const names=new Map(accounts.map(a=>[a.history.token,a]));
  const byId=new Map(posts.map(p=>[p.ID,p]));
  need(names.size===2&&byId.size===posts.length,'unique accounts and publications');
  const posted=posts.map((p,i)=>{
    need(id(p.ID)&&names.has(p.token)&&p.Sequence===i+1&&typeof p.Body==='string'&&p.Body.length>0,'post');
    return p.ID;
  });

  // Use the historical owner and epoch, never today's owner, to credit an action.
  const changes=new Map();
  for(const [token,a] of names){
    need(id(token)&&a.changes.length>0&&a.changes.length<=through-4,'account');
    const rows=transfers.filter(t=>t.ID===token);
    let prior=zero;
    for(const [j,t] of rows.entries()){
      need(t.From===prior&&addr(t.To)&&t.To!==zero&&t.To!==t.From&&
        Number.isSafeInteger(t.Block)&&t.Block>=5&&t.Block<=through&&
        (!j||t.Block>rows[j-1].Block),'holder history');
      prior=t.To;
    }
    need(rows.length===1||rows.length===2,'ownership epochs');
    changes.set(token,rows);
    const end=a.changes.at(-1),view=a.history;
    let previous=4;
    for(const v of a.changes){
      need(Number.isSafeInteger(v.height)&&v.height>previous&&v.height<=through&&id(v.block),'order');
      previous=v.height;
      const owners=rows.filter(t=>t.Block<=v.height);
      need(v.owner===owners.at(-1)?.To&&v.Epoch===String(owners.length),'owner at snapshot');
      for(const k of components)units(v[k]);
      need(units(v.Pending)<=units(v.Rewards)&&units(v.Pending)<=units(v.Credit),'pending included');
      need(same(v.postIds,posts.filter(p=>p.token===token&&p.Block<=v.height).map(p=>p.ID)),'post inventory');
    }
    need(rows.every(t=>a.changes.some(v=>v.height===t.Block))&&end.owner===view.holderAtView&&
      end.Epoch===view.epochAtView&&same(components.map(k=>end[k]),
      [view.credit,view.stake,view.earnedDirect,view.rewards,view.pending]),'current account');
  }
  const handovers=transfers.filter(t=>t.From!==zero);
  need(handovers.length===1&&handovers[0].Block===at&&names.has(handovers[0].ID),'single handoff');
  function owner(token,who,epoch,height){
    const rows=changes.get(token);
    need(rows&&addr(who)&&rows.some((r,i)=>r.To===who&&String(i+1)===epoch&&r.Block<=height&&
      (!rows[i+1]||rows[i+1].Block>=height)),'writer or recipient epoch');
  }

  const events=accounts.flatMap(a=>a.history.outgoing).sort(order);
  const counts={publish:0,like:0,recaw:0,follow:0},published=[];
  let prev;
  for(const e of events){
    need(id(e.blockHash)&&Number.isSafeInteger(e.height)&&e.height>=5&&e.height<=through&&
      Number.isSafeInteger(e.receiptIndex)&&e.receiptIndex>=0&&e.receiptIndex<book.receiptCount&&
      (!prev||order(prev,e)<0)&&Object.hasOwn(counts,e.kind),'event position');
    prev=e;
    counts[e.kind]++;
    owner(e.actor,e.actorHolder,e.actorEpoch,e.height);
    need(units(e.charge)===units(e.pool)+units(e.direct)&&units(e.pool)>0n,'action split');
    if(e.kind==='publish'){
      const p=byId.get(e.post),writer=names.get(e.actor).history;
      need(p&&e.recipient===null&&e.direct==='0'&&e.actor===p.token&&p.Block===e.height&&
        p.blockHash===e.blockHash&&p.Writer===e.actorHolder&&p.Epoch===e.actorEpoch&&
        p.holderAtView===writer.holderAtView&&p.epochAtView===writer.epochAtView,'original author');
      published.push(e.post);
    }else{
      owner(e.recipient,e.recipientHolder,e.recipientEpoch,e.height);
      need(e.actor!==e.recipient&&units(e.direct)>0n&&
        (e.kind==='follow'?e.post===null:published.includes(e.post)&&
          byId.get(e.post).token===e.recipient),'event payee');
    }
  }
  need(same(posted,published)&&Object.keys(counts).every(k=>counts[k]===book.socialCounts[k]),'post coverage');
  for(const p of posts){
    const activity=events.filter(e=>e.post===p.ID);
    need(p.likes===activity.filter(e=>e.kind==='like').length&&
      p.reCAWs===activity.filter(e=>e.kind==='recaw').length,'post counts');
  }
  for(const [token,a] of names){
    const v=a.history,incoming=events.filter(e=>e.recipient===token),outgoing=events.filter(e=>e.actor===token);
    const refs=new Set([...incoming,...outgoing].map(e=>e.post));
    need(same(v.incoming,latest(incoming))&&same(v.outgoing,latest(outgoing))&&
      same(v.postRefs,latest(posted.filter(k=>refs.has(k))))&&
      same(v.followers,incoming.filter(e=>e.kind==='follow').map(e=>e.actor))&&
      same(v.following,outgoing.filter(e=>e.kind==='follow').map(e=>e.recipient))&&
      units(v.earnedDirect)===sum(incoming,e=>e.direct),'income or social history');
  }

  // Earned amounts are cumulative. Adding them again would double count credit.
  const credit=sum(accounts,a=>a.history.credit),stake=sum(accounts,a=>a.history.stake);
  need(credit===units(pool.totalCredit)&&stake===units(pool.totalStaked)&&
    credit+stake===units(book.deposited)-units(book.withdrawn)&&
    credit+stake+units(book.surplus)===units(pool.escrow)&&
    sum(accounts,a=>a.history.rewards)===sum(events,e=>e.pool),'pool or income');
  need(holders.length>0&&holders.length<=16&&holders.every(([who],i)=>addr(who)&&(!i||holders[i-1][0]<who))&&
    sum(holders,h=>h[1])===units(book.issued),'token supply');

  const t=handovers[0],a=names.get(t.ID),i=a.changes.findIndex(x=>x.height===at);
  const before=a.changes[i-1],after=a.changes[i];
  need(i>0&&before.owner===t.From&&after.owner===t.To&&
    components.every(k=>units(before[k])>0n&&before[k]===after[k])&&
    same(before.postIds,after.postIds)&&before.postIds.some(k=>byId.get(k).Writer===t.From&&
      byId.get(k).Epoch===before.Epoch&&byId.get(k).Block<at),'funded handoff');
  // Use the exact private history representation in custody.mjs. Only the
  // digest goes into the comparison. Don't write a second copy of the rows.
  const {postRefs,...history}=a.history;
  return {scope,privateOutput:true,through,changes:a.changes,
    history:{...history,posts:postRefs.map(k=>byId.get(k))},
    accountStorageCompared:true,checkedStorageHeights,allHeightsStorageChecked:false,
    walletNonceRecovered:false,transactionReplay:false,transactionAssociation:false,
    publicFinality:false,initialTrustEstablished:false,independentCustody:false,signingAuthorityRecovered:false};
}
