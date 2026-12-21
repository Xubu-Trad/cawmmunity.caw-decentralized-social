// Private comparisons for a prospective outage. None of these messages is
// authenticated. They belong on pre-established private operator channels.
import {createHash} from 'node:crypto';
import {need} from '../state/trie.mjs';

export const digest=(...fields)=>createHash('sha256').update(
  JSON.stringify(['caw/witness/1',...fields])).digest('hex');
export const pin=p=>typeof p==='string'&&/^[a-f0-9]{64}$/.test(p)&&p!=='0'.repeat(64);
export function distinct(items){
  need(items.every(pin)&&new Set(items).size===items.length,'values expected');
}

export function session(revision,kind,round,reference,a,b,seal){
  need(typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision)&&!/^0+$/.test(revision),'revision');
  need(['example-paths','trial-paths','trial-legacy-zero'].includes(kind),'proof policy');
  distinct([round,reference,a,b,seal]);
  const joined=createHash('sha256').update(
    JSON.stringify(['caw/next-outage/1','both',round,a,b])).digest('hex');
  need(joined===seal,'ordered offers');
  return digest('participants',revision,kind,round,reference,seal);
}

export function arrival(revision,params,card,inputs,check){
  const [side,kind,mode,id,fp]=params;
  need(['a','b'].includes(side)&&['records','held'].includes(mode)&&pin(card),'holder');
  need(check.matchesEarlierCard&&check.checkedPriorAgreement&&check.kind===kind&&check.mode===mode,
    'reopen before attendance');
  const context=session(revision,kind,id,fp,...inputs);
  const commitment=digest('inventory',context,side,mode,card);
  return {type:'private-arrival-1',context,side,mode,commitment,
    temporary:check.temporaryLocationDetected,files:check.files};
}

// Select the transfer from the receipts themselves. Deliberately no name,
// public key, post digest, account, amount, provider, file path or local time.
// Never export the private comparison value. The input can be guessable.
export function outcome(ready,challenge,own,peer,result,book){
  const {recovered:r}=result;
  need(result.otherResponseMatches&&r.privateOutput&&r.accountStorageCompared&&
    result.side===ready.side&&r.through===result.blocks,'actual local recovery');
  distinct([ready.context,ready.commitment,challenge,own,peer]);
  const example=result.blocks===12;
  const i=r.changes.findIndex(v=>v.height===(example?12:20));
  need(i>0,'transferred name');
  const x=r.changes[i-1],y=r.changes[i];
  need(x.owner!==y.owner&&BigInt(x.Epoch)+1n===BigInt(y.Epoch),'transfer');
  for(const f of ['Credit','Stake','Direct','Rewards','Pending'])
    need(x[f]===y[f]&&BigInt(y[f])>0n,'funded continuity');
  need(r.history.posts.some(p=>p.Writer===x.owner&&p.Epoch===x.Epoch&&
    p.Block<y.height&&x.postIds.includes(p.ID)&&y.postIds.includes(p.ID)),'prior writer');
  need(book.accounts.length===result.names&&book.posts.length===result.posts&&
    book.allViewsReplayed===result.views&&!book.peerChecked,'complete account book');
  const totals=[result.blocks,result.views,result.receipts,result.failed,result.names,result.posts,
    ...result.checkedStorageHeights,r.changes.length];
  // Include the private *output* as well as comparing the input-dependent
  // peer responses. Both storage formats must reconstruct exactly the same rows.
  return {type:'private-outcome-1',arrival:ready,challenge,
    sent:digest('exchange',challenge,own),received:digest('exchange',challenge,peer),
    result:digest('reconstruction',ready.context,challenge,r,book),totals};
}
