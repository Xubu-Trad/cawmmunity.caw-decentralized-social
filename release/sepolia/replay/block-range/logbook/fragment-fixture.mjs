// Invented example split before a subscriber receives any files.
// Neither side has a contiguous history or a complete multi-receipt block.
import {unpack} from './recover.mjs';
import {encode} from './adopt-fixture.mjs';

export function fragments(fixture){
  const {files,options}=fixture;
  const {points,...pins}=options;
  const {blocks,batches,proofs}=unpack(files,pins.end);
  const sets=[[],[]],headers=[],receipts=[],paths=[];
  for(let n=1;n<=pins.end;n++){
    const h=blocks.get(n)[0];headers.push(h);
    sets[n%2].push(h);
    const batch=batches.get(n)?.[0]??[];
    for(const [i,r] of batch.entries()){
      receipts.push(r);sets[(i+n+1)%2].push(r);
    }
  }
  for(const [i,p] of proofs.entries()){
    paths.push(p);sets[i%2].push(p);
  }
  // Change order, mix wrapped and unwrapped results. No side has a useful
  // transaction label. Receipt proof must never rely on it.
  const deliveries=sets.map((set,i)=>encode(set.slice().reverse().map((value,n)=>{
    const row={...value,serviceHint:'discard',transactionHash:'not-a-commitment'};
    if('transactions' in value)row.transactions=[];
    return (n+i)%2?{jsonrpc:'2.0',id:n+101,result:row}:row;
  })));
  return {pins,sets,headers,receipts,paths,deliveries};
}
