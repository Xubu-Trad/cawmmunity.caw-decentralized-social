import {createHash} from 'node:crypto';
// Shared comparison format, independently calculated in replay_slots.py.
// Ordered tuples avoid depending on property order or locale-specific sorts.
export function comparison(point,v){
  const fields=[point,v.head,v.receipts,v.reverted,v.gas,v.pool.totalCredit,
    v.pool.totalStaked,v.pool.escrow,v.walletTokens];
  const moved=v.transfers.map(t=>[t.Block,t.ID,t.From,t.To]);
  const values=Array.from(v.records.keys()).sort().map(id=>{
    const a=v.records.get(id);
    const posts=(a.posts??[]).map(p=>[p.ID,p.Block,p.Sequence,p.Writer,p.Epoch,p.Body]);
    return [id,a.owner,a.Epoch,a.Credit,a.Stake,a.Direct,a.Rewards,a.Pending,posts];
  });
  return createHash('sha256').update(JSON.stringify(['caw/local-view/1',fields,moved,values])).digest('hex');
}
