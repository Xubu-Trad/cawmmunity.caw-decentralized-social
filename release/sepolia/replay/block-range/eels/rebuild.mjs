// One read-only recovery from ordinary headers, four selected-height
// account paths and raw transaction groups. The private worker does not
// receive a name. No receipts, storage answers or application are inputs.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {openFragments} from '../../fragments/store.mjs';
import {chain,data,hash,need,rlp,tuple} from '../state/trie.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {recover,selected} from '../logbook/recover.mjs';
import {timeline} from '../logbook/activity.mjs';
import {trialRequests,verifyTrial} from '../logbook/inventory.mjs';
import {replayPrefix,select,stopped} from './proof-repair.mjs';

const lines=rows=>Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
const limit=8*1024*1024;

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

// This pure receiving check also runs on invented test frames. Only the
// command below may describe a successful local execution of mined data.
export function checkPrefix(bytes,pins,name=null){
  const {point,end,tip,binding}=pins;
  need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit,'private pipe');
  const raw=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));
  need(tuple(raw,4)&&raw[0]==='caw/local-rebuild/1','pipe schema');
  const [,frame,blocks,expected]=raw;
  need(tuple(frame,5)&&tuple(frame[3],4)&&tuple(frame[4],0)&&tuple(blocks,point),'private records');
  const [,suffix,nodes,programs]=frame;
  const root=chain(suffix,point,end,tip);
  const anchor=hash(rlp(suffix[0].map(x=>data(x))));
  const short={point,end:point,tip:anchor,binding};
  const headers=[],receipts=[];
  for(const [i,row] of blocks.entries()){
    need(tuple(row,2)&&row[0].number==='0x'+(i+1).toString(16)&&tuple(row[0].transactions,0)&&
      Array.isArray(row[1])&&row[1].length<=128,'prefix order');
    headers.push(row[0]);
    if(row[1].length)receipts.push(row[1]);
  }
  need(receipts.length>0,'no receipts');
  const trie=openFragments([{nodes,code:[]}]);
  const accounts=programs.map(([address])=>trie.proofOnly(root,address).proof);
  const files=[lines(headers),lines(receipts),lines(accounts)];
  const history=recover(files,{...short,points:[point]});
  const book=history.views.get(point);
  need(comparison(point,book)===expected,'execution and receipt totals or attribution');

  // Derive the accounting route for all names regardless of which one is
  // read. Check every selected path against both the suffix and the prefix.
  const packet=Buffer.from(JSON.stringify(frame)),proofs=[];
  let bytesInProofs=0;
  for(;;){
    const missing=trialRequests(files,proofs,short);
    if(!missing.length)break;
    need(proofs.length<32,'round budget');
    const proof=select(packet,pins,lines(missing),{trial:true});
    bytesInProofs+=proof.raw.length;
    need(bytesInProofs<=2*limit,'combined proof budget');
    proofs.push(proof.raw);
  }
  const audit=verifyTrial(files,proofs,short);
  need(audit.totalsMatch&&audit.allReceiptNamesCompared,'account agreement');
  const feed=timeline(files,short);
  const summary={point,end,names:book.records.size,receipts:book.receipts,reverted:book.reverted,
    transfers:book.transfers.filter(t=>BigInt(t.From)!==0n).length,
    counts:feed.summary.counts,actionsCreditingDifferentHolderThanWriter:feed.summary.actionsCreditingDifferentHolderThanWriter,
    matchedStoragePaths:audit.checkedSlots,localZeroPaths:audit.retainedZeroRecords,
    rounds:proofs.length,allBalancesMatched:true,writerAndPostHistoryMatched:true};
  if(name===null)return summary;
  const {account,transfers,pool}=selected(history,point,name);
  const activity=feed.byName(name);
  need(activity.holderAtView===account.owner&&activity.token===account.tokenId,'selected holder');
  return {...summary,localSelection:{transfers,pool,activity}};
}

function read(args){
  const restricted=args[0]==='--isolated';
  const [mode,...rest]=args.slice(restricted?1:0);
  need(mode==='--trial-summary'||mode==='--trial-name','read mode');
  need(mode!=='--trial-name'||(!process.stdout.isTTY&&!process.stdin.isTTY),'private name I/O');
  const name=mode==='--trial-name'?selection():null;
  const input=[...(restricted?['--isolated']:[]),'--rebuild',...rest];
  const {pins,bytes,isolated}=replayPrefix(input);
  const result=checkPrefix(bytes,pins,name);
  return {scope:'LOCAL_REPLAY_AND_RECEIPT_REBUILD',...result,
    replayIsolated:isolated,executedThrough:pins.point,headersChecked:pins.end,
    suppliedReceipts:0,suppliedStoragePaths:0,suppliedNamesToReplay:0,
    laterBodies:0,programAccountsProved:4,independentCustody:false,publicFinality:false,
    tipAuthenticationEstablished:false,worldStateProved:false,signingAuthorityRecovered:false,
    writeEnabled:false,publicReleaseReady:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(read(process.argv.slice(2)))}catch(e){stopped(e)}
}
