// Some archives implement only eth_getTransactionReceipt. Treat hashes as
// lookup hints from that specific source. The caller must check the whole
// ordered result against the selected receipt root before using any data.
import {need} from '../state/trie.mjs';
const id=s=>typeof s==='string'&&/^0x[0-9a-f]{64}$/.test(s);
const q=n=>'0x'+n.toString(16);
export async function individual(block,fetchOne,limit=128){
  const labels=block.transactions;
  need((limit===128||limit===512)&&Array.isArray(labels)&&labels.length>0&&labels.length<=limit&&
    labels.every(id)&&new Set(labels).size===labels.length&&id(block.hash),'receipt hints');
  const rows=[];
  let size=2;
  for(const [i,key] of labels.entries()){
    const row=await fetchOne(key,i);
    need(row&&row.blockHash===block.hash&&row.blockNumber===block.number&&
      row.transactionHash===key&&row.transactionIndex===q(i)&&Array.isArray(row.logs),'receipt lookup');
    need(row.logs.every(x=>!Object.hasOwn(x,'transactionHash')||x.transactionHash===key),'log lookup');
    size+=Buffer.byteLength(JSON.stringify(row))+1;
    need(size<=1048576,'receipt group size');
    rows.push(row);
  }
  return rows;
}
