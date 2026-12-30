// Disposable synthetic input only. Expand the frozen 17-block photo example
// to the fixed rehearsal shape. No caller-selected name, EVM execution,
// transaction proofs, real accounts, keys, signatures or provider calls.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function fictional(checkout,variant='a'){
  assert.equal(process.platform,'linux');
  assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
  assert(['a','b'].includes(variant));
  const base=resolve(checkout,'release/sepolia/replay/block-range/logbook');
  const load=k=>import(pathToFileURL(resolve(base,k+'.mjs')).href);
  const {successive}=await load('photo-example');
  const {data,hash,need,word,rlp,concat,mapping,tableWitness}=await load('../state/trie');
  const {recoverRange}=await load('recover');
  const {receiptsRoot,emptyRoot}=await load('receipts');
  const {anchor,walk,encode,commitment,limits,rebuild,bytes,digest}=await load('range-reader');
  const {observation,prepare}=await load('transfer-boundaries');
  const text=s=>Buffer.from(s,'utf8');
  const hex=b=>'0x'+b.toString('hex');
  const q=n=>'0x'+n.toString(16);
  const w=n=>word(BigInt(n));
  const pad=n=>hex(w(n));
  const int=n=>{const b=w(n),i=b.findIndex(v=>v!==0);return i<0?Buffer.alloc(0):b.subarray(i)};
  const money=n=>BigInt(n)*10n**18n;
  const slot=(x,y)=>mapping(w(x),BigInt(y));
  const list=rows=>Buffer.concat(rows.map(encode));
  const decode=b=>b.toString('utf8').trimEnd().split('\n').map(JSON.parse);

  // Receipt and account encodings follow the pinned photo-example.mjs.
  function batch(n,tx){
    let bloom=0n,gas=0;
    const receipts=[],values=[];
    for(const [i,logs] of tx.entries()){
      gas+=500000;
      let bits=0n;
      const entries=(logs??[]).map(({address,topics,data:body})=>{
        for(const item of [address,...topics]){
          const h=data(hash(data(item)));
          for(const pos of [0,2,4])bits|=1n<<BigInt(h.readUInt16BE(pos)%2048);
        }
        return [data(address),topics.map(s=>data(s)),data(body)];
      });
      const type=(n+i)%3,ok=logs===null?0:1;
      const filter=data('0x'+bits.toString(16).padStart(512,'0'));
      bloom|=bits;
      const body=rlp([int(ok),int(gas),filter,entries]);
      values.push(type?concat(int(type),body):body);
      receipts.push({blockNumber:q(n),transactionIndex:q(i),type:q(type),status:q(ok),
        cumulativeGasUsed:q(gas),logsBloom:hex(filter),logs:logs??[]});
    }
    return {gas,root:receiptsRoot(values),receipts,bloom:'0x'+bloom.toString(16).padStart(512,'0')};
  }

  const old=new Map([11,12,15,16,17].map(n=>[n,successive(n,n>=16?variant:'a')]));
  const fixture=old.get(17),{origin,roles}=fixture.settings;
  const [asset,,pool]=roles.map(x=>x[0]);
  const tx=Array.from({length:31},()=>[]);
  // Two old groups now share a block. Extra failed receipts have no effects.
  const move={12:21,13:22,14:22,15:23,16:24,17:25};
  for(const receipt of decode(fixture.held[2]).flat()){
    const n=Number(receipt.blockNumber);
    tx[move[n]??n].push(receipt.status==='0x0'?null:structuredClone(receipt.logs));
  }
  for(const n of [13,15,19])tx[n]=[null];
  const other='0x'+'b7'.repeat(20);
  const one=structuredClone(tx[5].at(-1)[0]);
  one.topics[2]=pad(other);
  one.data=pad(money(1));
  tx[5].push([one]);
  // The second writer transfers too, but has no direct earnings. The fourth
  // post belongs to that name's new epoch, after the last transfer.
  const later=structuredClone(tx[8][1]),[pub,,action]=later;
  const token=pub.topics[2],newHolder='0x'+'c6'.repeat(20);
  const transfer=structuredClone(tx[21][0][0]);
  transfer.topics=[transfer.topics[0],pub.topics[3],pad(newHolder),token];
  tx[28].push([transfer]);
  const body=text('A second keeper. もうひとりの守り手');
  const postID=hash(concat(w(11155111),w(pool),w(4),data(token),w(2),data(hash(body))));
  pub.topics=[pub.topics[0],postID,token,pad(newHolder)];
  pub.data=hex(concat(w(2),w(64),w(body.length),body,Buffer.alloc((32-body.length%32)%32)));
  action.data=pad(2)+action.data.slice(66);
  tx[30].push(later);
  assert.equal(tx.flat().length,30);

  function state(n,prior){
    // Reuse only the public example's cell values, never its claimed root.
    const cells=roles.map(()=>new Map());
    const set=(i,key,value)=>cells[i].set(hash(key),q(BigInt(value)));
    for(const group of decode(old.get(prior).held[4])){
      const i=roles.findIndex(x=>x[0]===group.address);
      // Non-membership answers report zero. They must stay absent from the table.
      for(const pair of group.storageProof)if(BigInt(pair.value)!==0n)set(i,data(pair.key,32),pair.value);
    }
    set(0,slot(other,0),money(1));
    set(0,slot(asset,0),money(20000000000000000n-112001n));
    if(n>=28){
      set(1,slot(token,2),newHolder);
      set(1,slot(token,8),2);
    }
    if(n===30){
      set(2,slot(token,1),money(13800));
      set(2,data(hash(concat(w(0),slot(0,9)))),(money(13000)<<128n)|money(100));
      const key=BigInt(hex(slot(postID,12)));
      [token,newHolder,2].forEach((v,i)=>set(2,w(key+BigInt(i)),v));
      set(2,w(11),4);
    }
    const root=Array.from({length:17},()=>Buffer.alloc(0));
    const rows=roles.map(([address,codeHash],i)=>{
      const table=tableWitness([...cells[i]].sort()),storageHash=table.root;
      const path=data(hash(data(address))),index=path[0]>>4;
      need(!root[index].length,'example addresses');
      const account=rlp([int(1),int(0),data(storageHash),data(codeHash)]);
      const leaf=rlp([concat(int(48+(path[0]&15)),path.subarray(1)),account]);
      root[index]=data(hash(leaf));
      return {leaf,table,address,codeHash,storageHash};
    });
    const head=rlp(root);
    const proof=(address,keys=[])=>{
      const {leaf,table,codeHash,storageHash}=rows.find(r=>r.address===address);
      return {address,codeHash,storageHash,nonce:'0x1',balance:'0x0',
        accountProof:[hex(head),hex(leaf)],storageProof:keys.map(k=>table.proof(data(k,32)))};
    };
    return {proof,root:hash(head)};
  }
  const points=[20,21,23,24,27,28,30];
  const states=new Map(points.map((n,i)=>[n,state(n,[11,12,15,16,17,17,17][i])]));
  // Roots without an observation are explicitly unmodelled. Every requested
  // observation, receipt root, body and parent link is checked by the reader.
  const blocks=[],batches=[],stops=new Map();
  let tip=origin;
  const fields=['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot','receiptsRoot',
    'logsBloom','difficulty','number','gasLimit','gasUsed','timestamp','extraData','mixHash','nonce',
    'baseFeePerGas','withdrawalsRoot','blobGasUsed','excessBlobGas','parentBeaconBlockRoot'];
  const numeric=new Set([7,8,9,10,11,15,17,18]);
  for(let n=1;n<=30;n++){
    const built=batch(n,tx[n]);
    const root=states.get(n)?.root??hash(concat(text('unmodeled'),w(n)));
    const dummy=hash(concat(text('no transaction proof'),w(n)));
    const header=[tip,hash(rlp([])),hex(Buffer.alloc(20)),root,tx[n].length?dummy:emptyRoot,built.root,
      built.bloom,0,n,30000000,built.gas,1900000000+n,hex(text('INVENTED')),pad(0),
      hex(Buffer.alloc(8)),1,emptyRoot,0,0,pad(0)];
    tip=hash(rlp(header.map((x,i)=>numeric.has(i)?int(x):data(x))));
    const block=Object.fromEntries(fields.map((k,i)=>[k,numeric.has(i)?q(header[i]):header[i]]));
    blocks.push({...block,hash:tip,uncles:[],withdrawals:[],
      transactions:tx[n].map((_,i)=>hash(concat(data(dummy),w(i))))});
    if(tx[n].length)batches.push(built.receipts.map(r=>({...r,blockHash:tip})));
    if(!states.has(n))continue;
    const current=states.get(n);
    const settings=limits(String(n),origin.slice(2),roles);
    const round=bytes(text('fictional observation '+n));
    const headers=list(blocks),programs=list(roles.map(([addr])=>current.proof(addr)));
    const held=[encode('0xaa36a7'),headers,list(batches),programs];
    const pins=anchor(settings,headers,programs),reference=commitment(pins,round);
    const history=recoverRange(held.slice(1,4),pins),answers=[];
    for(let i=1;i<=2;i++){
      const step=walk(history,answers);
      if(step.complete)break;
      assert.equal(step.stage,i);
      for(const {method,params:[addr,keys,at]} of step.ask){
        assert(method==='eth_getProof'&&at.blockHash===tip&&at.requireCanonical);
        answers.push(current.proof(addr,keys));
      }
    }
    held.push(list(answers));
    const result=rebuild(held,settings,round,reference);
    const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
    const watch={settings,tip:tip.slice(2),round,reference,headers,programs,seal};
    stops.set(n,{watch,held,original:encode(result.receipt)});
  }
  const end=stops.get(30);
  const card=observation(stops.get(20).watch,end.watch);
  const inputs={card,outside:bytes(card),original:end.original,retained:bytes(end.original),ordinary:end.held};
  const plan=prepare(inputs);
  assert.deepEqual(plan.required,points.slice(0,-1));
  const earlier=new Map(plan.required.map(n=>[n,stops.get(n).held[4]]));
  const inventory=plan.inventory(earlier);
  const {summary,page}=plan.restore(earlier,inventory,bytes(inventory));
  assert.deepEqual(summary.checkedSlots,[37,37,40,40,40,40,43]);
  assert.equal(summary.fundedWriterTransfers,3);
  assert.equal(summary.positiveFiveComponentTransfers,2);
  assert.equal(summary.receipts,30);
  assert.equal(summary.posts,4);
  assert.equal(summary.names,2);
  assert(!summary.originAuthenticated&&!summary.independentCustody&&!summary.release);
  return {inputs,earlier,inventory,page};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await fictional(process.argv[2]);
  console.log('Synthetic control only. Seven proof heights and three writer transfers checked.');
}
