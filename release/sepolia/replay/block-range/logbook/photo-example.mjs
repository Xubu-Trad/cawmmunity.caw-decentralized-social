// TEST INPUT ONLY. Reproduce the committed tip in reading-drill.mjs
// from the public 12-block example without Python, Go, RPC or user data.
// Optional extension through 17 adds a reCAW on the earlier writer's
// post, a second transfer and a follow. Storage is modeled independently.
// Synthetic state only at 11–17, no transaction proof, no execution.
import {rawData} from './custody-archive-fixture.mjs';
import {data,hash,need,word,rlp,concat,mapping,tableWitness} from '../state/trie.mjs';
import {recoverRange} from './recover.mjs';
import {receiptsRoot,emptyRoot} from './receipts.mjs';
import {anchor,walk,encode,commitment,limits,rebuild,bytes} from './range-reader.mjs';

export const sampleJPEG=Buffer.from('/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z','base64');
export const sampleTip='0xc25b1184fc3b83bc16430c881af8daf036bdd6d96840af4ad6323c27ccfc4829';
const text=s=>Buffer.from(s,'utf8');
const hex=b=>'0x'+b.toString('hex');
const q=n=>'0x'+n.toString(16);
const w=n=>word(BigInt(n));
const pad=n=>hex(w(n));
const row=(...values)=>hex(concat(...values.map(w)));
const int=n=>{const b=w(n),i=b.findIndex(v=>v!==0);return i<0?Buffer.alloc(0):b.subarray(i)};
const add=(a,n)=>BigInt(a)+BigInt(n);
const money=n=>BigInt(n)*10n**18n;
const slot=(x,y)=>mapping(w(x),BigInt(y));
const list=rows=>Buffer.concat(rows.map(encode));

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

function state(roles,posts,old,other,n,third){
  const [asset,,pool,wallet]=roles.map(x=>x[0]);
  const [a,b]=posts.map(x=>x.name),after=n>=13,changed=n>=12;
  const movement=n>=14?-5000:n===13?2500:0;
  const direct=n===17?26000:n>=15?2000:0;
  const due=n===17?8000:n>=15?2000:0;
  // Same four storage tables as the invented Python control. Derive
  // keys from the actual photo-bearing texts, never from display labels.
  const cells=[[],[],[],[]];
  const set=(i,k,v)=>cells[i].push([hash(typeof k==='number'?w(k):k),q(BigInt(v))]);
  const token=(addr,amount)=>set(0,slot(addr,0),money(amount));
  const issued=20000000000000000n;
  token(asset,issued-112000n);token(wallet,12000-movement);token(pool,100000+movement);
  set(0,2,money(issued));
  for(const [id,holder,period] of [[a,n>=16?third:changed?wallet:old,n>=16?3:changed?2:1],[b,other,1]]){
    set(1,slot(id,2),holder);set(1,slot(id,8),period);
  }
  const amount=(id,i,v)=>set(2,slot(id,i),money(v));
  amount(a,1,after?46900+movement+direct:46500);
  amount(a,2,100);amount(a,3,1600+direct);
  if(after)amount(a,4,5400);
  amount(b,1,n===17?18800:n>=15?48800:47800);
  amount(b,2,200);amount(b,4,n>=15?10000:5000);
  set(2,5,money(99700+movement));set(2,6,money(300));set(2,7,2);set(2,slot(b,8),1);
  set(2,10,1);set(2,11,after?3:2);
  const leaf=(level,j,stake,pending)=>set(2,data(hash(concat(w(j),slot(level,9)))),
    (money(pending)<<128n)|money(stake));
  leaf(0,0,100,after?due:5400);leaf(0,1,200,n>=15?0:after?5000:0);leaf(1,0,300,0);
  for(const p of posts.slice(0,after?3:2)){
    const key=hex(slot(p.id,12));
    [p.name,p.writer,p.period].forEach((value,i)=>set(2,w(add(key,i)),value));
  }
  set(3,0,n>=14?4:n===13?3:1);
  const root=Array.from({length:17},()=>Buffer.alloc(0));
  const rows=roles.map(([address,codeHash],i)=>{
    const table=tableWitness(cells[i].sort()),storageHash=table.root;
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

export function photoExample(){
  return successive(14);
}

export function successive(end,branch='a'){
  need(Number.isSafeInteger(end)&&end>=11&&end<=17&&
    (branch==='a'||branch==='b'&&end>=16),'invented interval');
  const third='0x'+(branch==='a'?'d3':'d4').repeat(20);
  const {roles,parts}=rawData('example');
  const [asset,,pool,wallet]=roles.map(x=>x[0]);
  const tx=[[]];
  for(let n=1;n<=12;n++){
    const rows=parts.batches.get(n)?.[0]??[];
    tx.push(rows.map(e=>e.status==='0x0'?null:structuredClone(e.logs)));
  }
  const [old,other]=tx[8].map(logs=>'0x'+logs[0].topics[3].slice(-40));
  const a=hash(text('mist')),b=hash(text('fern'));
  const bodies=['The light above the valley. 灯をともす\n[image:sha256:'+bytes(sampleJPEG)+']',
    '↳ 0x'+'dc'.repeat(32)+'\nدریچه‌ای رو به باغ',
    'The lantern has changed hands. 引き継ぐ灯\n[image:sha256:'+'fa'.repeat(32)+']'];
  const posts=bodies.map((value,i)=>{
    const name=i===1?b:a,period=i===2?2:1,writer=[old,other,wallet][i],body=text(value);
    const id=hash(concat(w(11155111),w(pool),w(i+1),data(name),w(period),data(hash(body))));
    const log={address:pool,topics:[tx[8][0][0].topics[0],id,name,pad(writer)],
      data:hex(concat(w(period),w(64),w(body.length),body,Buffer.alloc((32-body.length%32)%32)))};
    return {name,period,writer,id,log};
  });
  const coins=(from,to,x)=>({address:asset,topics:[tx[5][0][0].topics[0],pad(from),pad(to)],data:pad(money(x))});
  const action=(kind,x)=>({address:pool,topics:tx[8][0][2].topics,data:row(2,kind,money(x),0,0)});
  tx[5].push([coins(asset,wallet,12000)]);
  tx[8][0][0]=posts[0].log;tx[8][1][0]=posts[1].log;
  tx[9][0][2].data=row(1,5,money(2000),posts[0].id,1);
  tx[12][0][0].topics[2]=pad(wallet);
  tx.push([[coins(wallet,pool,2500),action(0,2500)],
    [posts[2].log,tx[8][0][1],action(4,5000)]],[[coins(pool,wallet,7500),action(1,7500)]]);
  // Fern reCAWs Mist's original post in period 2. A new person
  // holds Mist by the time Fern follows the name in period 3.
  function interact(kind,cost,credit,target,period){
    const logs=structuredClone(tx[9][0]);
    logs[0].data=row(money(credit),0);
    logs[1].data=row(money(cost-credit),money(100));
    logs[2].data=row(1,kind,money(cost),target,period);
    return logs;
  }
  const transfer=structuredClone(tx[12][0]);
  transfer[0].topics[1]=pad(wallet);
  transfer[0].topics[2]=pad(third);
  tx.push([interact(6,4000,2000,posts[0].id,2)],[transfer],
    [interact(7,30000,24000,a,3)]);
  const fields=['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot','receiptsRoot',
    'logsBloom','difficulty','number','gasLimit','gasUsed','timestamp','extraData','mixHash','nonce',
    'baseFeePerGas','withdrawalsRoot','blobGasUsed','excessBlobGas','parentBeaconBlockRoot'];
  const numeric=new Set([7,8,9,10,11,15,17,18]);
  const origin=parts.blocks.get(1)[0].parentHash,blocks=[],batches=[];
  let tip=origin,last;
  for(let n=1;n<=end;n++){
    const built=batch(n,tx[n]);
    if(n>=11)last=state(roles,posts,old,other,n,third);
    const root=last?.root??hash(concat(text('unmodeled'),w(n)));
    const dummy=hash(concat(text('no transaction proof'),w(n)));
    const header=[tip,hash(rlp([])),hex(Buffer.alloc(20)),root,tx[n].length?dummy:emptyRoot,built.root,
      built.bloom,0,n,30000000,built.gas,1900000000+n,hex(text('INVENTED')),pad(0),
      hex(Buffer.alloc(8)),1,emptyRoot,0,0,pad(0)];
    tip=hash(rlp(header.map((x,i)=>numeric.has(i)?int(x):data(x))));
    const block=Object.fromEntries(fields.map((k,i)=>[k,numeric.has(i)?q(header[i]):header[i]]));
    blocks.push({...block,hash:tip,uncles:[],withdrawals:[],
      transactions:tx[n].map((_,i)=>hash(concat(data(dummy),w(i))))});
    if(n===14)need(tip===sampleTip,'Python reading control tip mismatch');
    if(tx[n].length)batches.push(built.receipts.map(r=>({...r,blockHash:tip})));
  }
  const opts=limits(String(end),origin.slice(2),roles);
  const round=end===14?'3'.repeat(64):bytes(text('invented round '+end+' '+branch));
  const held=[encode('0xaa36a7'),list(blocks),list(batches),list(roles.map(([addr])=>last.proof(addr)))];
  const pins=anchor(opts,held[1],held[3]),reference=commitment(pins,round);
  const history=recoverRange(held.slice(1,4),pins),answers=[];
  for(let i=1;i<=2;i++){
    const step=walk(history,answers);
    if(step.complete)break;
    need(step.stage===i,'ordered example queries');
    for(const {method,params:[addr,keys,at]} of step.ask){
      need(method==='eth_getProof'&&at.blockHash===tip&&at.requireCanonical,'expected example proof');
      answers.push(last.proof(addr,keys));
    }
  }
  held.push(list(answers));
  const result=rebuild(held,opts,round,reference);
  return {held,settings:opts,round,reference,seal:encode(result.receipt)};
}
