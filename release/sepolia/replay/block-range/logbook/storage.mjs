// Optional cross-check. It is never safe to equate a log claim with a
// storage fact. The reader independently opens all four storage commitments.
import assert from 'node:assert/strict';
import {accountsAt,pendingAt} from '../state/read.mjs';
import {need,data,word,mapping,chain} from '../state/trie.mjs';

export function checkStorage(history,point,file){
  const {binding,tip,end}=history;
  const v=history.views.get(point);
  need(Buffer.isBuffer(file)&&file.length<=8*1024*1024&&v,'storage point');
  const raw=JSON.parse(file.toString('utf8'));
  need(Array.isArray(raw)&&raw.length===5&&raw[0]==='caw/local-storage/1'&&
    Buffer.from(JSON.stringify(raw)+'\n').equals(file),'storage file');
  const [,headers,nodes,accounts,entries]=raw;
  const root=chain(headers,point,end,tip);
  need(root===history.headers[point-1][3],'storage chain');
  const [asset,registry,pool,wallet]=accountsAt(root,nodes,accounts,binding);
  for(const [holder,balance] of v.holders){
    need(asset(mapping(word(BigInt(holder)),0n))===balance,'token holder');
  }
  need(asset(word(2n))===BigInt(v.issued),'token supply');
  const amount=addr=>asset(mapping(word(BigInt(addr)),0n));
  need(amount(history.roles[2])===BigInt(v.pool.escrow)&&
    amount(history.roles[3])===BigInt(v.walletTokens),'backing and wallet');
  need(pool(word(5n))===BigInt(v.pool.totalCredit)&&pool(word(6n))===BigInt(v.pool.totalStaked)
    &&pool(word(7n))===BigInt(v.active)&&pool(word(11n))===BigInt(v.posts),'aggregate storage');
  need(Array.isArray(entries)&&entries.length===v.posts,'post count');
  const seen=new Set();
  for(const [id,a] of v.records){
    const key=data(id,32),stake=pool(mapping(key,2n));
    const pending=pendingAt(pool,key,stake);
    need(registry(mapping(key,2n))===BigInt(a.owner)&&registry(mapping(key,8n))===BigInt(a.Epoch),'name storage');
    need(String(stake)===a.Stake&&String(pending)===a.Pending&&
      String(pool(mapping(key,1n))+pending)===a.Credit&&String(pool(mapping(key,3n)))===a.Direct&&
      String(pool(mapping(key,4n))+pending)===a.Rewards,'per-name earnings');
    for(const p of a.posts??[]){
      const pos=BigInt('0x'+mapping(data(p.ID,32),12n).toString('hex'));
      need(pool(word(pos))===BigInt(id)&&pool(word(pos+1n))===BigInt(p.Writer)
        &&pool(word(pos+2n))===BigInt(p.Epoch),'author storage');
      need(!seen.has(p.Sequence),'duplicate sequence');seen.add(p.Sequence);
      assert.deepEqual(entries[p.Sequence-1],[id,p.Epoch,p.Body]);
    }
  }
  need(seen.size===v.posts,'missing posts');
  return {storagePoint:point,accountPaths:4,names:v.records.size,posts:v.posts,balances:v.holders.size,
    supplyChecked:true,liabilitiesChecked:true,accountStorageCompared:true,walletNonce:String(wallet(word(0n)))};
}
