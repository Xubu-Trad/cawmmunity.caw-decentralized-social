// Private, in-memory view of a verified transfer-boundary archive. No I/O.
// Call only with ordinary bytes and separately retained references. A match
// cannot establish who controlled those references or when they were saved.
import {prepare} from '../transfer-boundaries.mjs';
import {need} from '../../state/trie.mjs';

const balances=['credit','stake','direct','rewards','pending'];
const order=(a,b)=>a.height-b.height||a.index-b.index;

export function timeline({card,original,ordinary,proofs,inventory},pins,select){
  const reader=prepare({card,original,ordinary,outside:pins.outside,retained:pins.original});
  const result=reader.restore(proofs,inventory,pins.inventory);
  // Select only after checking every account, including the other side of
  // reactions. Never pass the selector to a source or use it to request keys.
  const {view}=result.page(select);
  const points=view.checkpoints;
  const last=points.at(-1);
  need(last.present&&last.height===view.blocks&&last.epoch===view.epoch&&
    last.owner===view.owner&&balances.every(k=>last[k]===view[k]),'terminal account');
  const posts=new Map(view.posts.map(p=>[p.id,p]));
  const handoffs=view.changes.slice().sort(order).map(t=>{
    const before=points.find(p=>p.height===t.height-1);
    const after=points.find(p=>p.height===t.height);
    // Only claim an individually measured handoff at two verified edges.
    // Other custody changes can appear without the additional storage proofs.
    const measured=!!(before?.present&&after?.present&&before.owner===t.from&&
      after.owner===t.to&&after.epoch===t.period&&BigInt(before.epoch)+1n===BigInt(t.period)&&
      balances.every(k=>before[k]===after[k])&&after.credit===t.credit&&after.stake===t.stake);
    return {...t,measured};
  });
  const actions=view.actions.slice().sort(order).map(event=>{
    const post=event.post===null?null:posts.get(event.post);
    need(post!==undefined,'missing original reference');
    return {...event,writer:post?.originalWriter??null,writerPeriod:post?.writerPeriod??null,
      creditedToSelection:event.recipient===view.name};
  });
  // All amounts are exact strings in base units. Credit already includes
  // pending stake rewards. Cumulative earnings are never spendable twice.
  return {scope:result.summary,originalSaveConfirmed:false,
    current:{owner:view.owner,epoch:view.epoch,credit:view.credit,stake:view.stake,
      direct:view.direct,rewards:view.rewards,pending:view.pending},
    points,handoffs,posts:view.posts.slice().sort(order),actions};
}
