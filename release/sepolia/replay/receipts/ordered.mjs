// Independent from the native clients. Rebuild commitments in the caller
// even when two transcripts agree. RLP indices are not state-trie keys.
import {createRequire} from 'node:module';
const {encodeRlp,toBeHex,keccak256}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const need=(value,reason)=>{if(!value)throw Error(reason);};
const int=n=>n===0n?'0x':toBeHex(n);
function bytes(x){
  need(typeof x==='string'&&/^0x(?:[0-9a-f]{2})+$/.test(x),'empty or noncanonical trie value');
  return x;
}
// Path is RLP(index) nibbles, never hashed. The compact prefix identifies a
// leaf vs extension and even vs odd length. Small nodes are nested lists.
export function root(values){
  need(Array.isArray(values)&&values.length>0&&values.length<=4096,'trie count');
  const entries=values.map((v,i)=>[encodeRlp(int(BigInt(i))).slice(2),bytes(v)]);
  const path=(key,leaf)=>'0x'+(key.length%2?(leaf?'3':'1'):(leaf?'20':'00'))+key;
  function child(xs,d){
    const c=node(xs,d),rlp=encodeRlp(c);
    return rlp.length<66?c:keccak256(rlp);
  }
  function node(xs,d){
    if(xs.length===1)return [path(xs[0][0].slice(d),true),xs[0][1]];
    let n=d;
    while(xs[0][0].length>n&&xs.every(([k])=>k[n]===xs[0][0][n]))n++;
    if(n>d)return [path(xs[0][0].slice(d,n),false),child(xs,n)];
    const branches=Array.from({length:16},()=>[]);
    for(const x of xs){
      need(x[0].length>d,'duplicate or prefix key');branches[parseInt(x[0][d],16)].push(x);
    }
    return [...branches.map(b=>b.length?child(b,d+1):'0x'),'0x'];
  }
  return keccak256(encodeRlp(node(entries,0)));
}


export function requireCommitments(header,transactions,receipts){
  need(transactions.length===receipts.length,'different ordered counts');
  need(root(transactions)===header.transactionsRoot,'ordered transaction root');
  need(root(receipts)===header.receiptsRoot,'ordered receipt root');
}
