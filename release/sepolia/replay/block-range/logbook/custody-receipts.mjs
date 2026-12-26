// Offline receipt holder. Reconstruct through every height, independently
// of the block-body execution holder. No RPC requests or program table dumps.
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {allTrialViews,bindingOf,flags,selected,unpack} from './recover.mjs';
import {transfer} from './verify.mjs';
import {file} from './private-files.mjs';
import {comparison} from './custody-comparison.mjs';

const digest=b=>createHash('sha256').update(b).digest('hex');
const h=row=>digest(JSON.stringify(row));
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&!/^0+$/.test(x);
const unique=a=>need(a.every(pin)&&new Set(a).size===a.length,'separate commitments');

function programs(proofs,round,expected,tip){
  // Proof order is arbitrary. The independently retained fingerprint fixes
  // the role order. Actual authentication happens under the terminal header.
  need(proofs.length===4&&proofs.every(p=>/^0x[0-9a-f]{40}$/.test(p.address)&&
    /^0x[0-9a-f]{64}$/.test(p.codeHash)&&p.storageProof?.length===0),'program accounts');
  function find(chosen,rest){
    if(rest.length===0){
      const k=bindingOf(chosen);
      if(h(['caw/pre-cutoff-reference/1','trial',round,170,tip,k])===expected)return k;
    }
    for(const row of rest){
      const result=find([...chosen,row],rest.filter(t=>t!==row));
      if(result)return result;
    }
  }
  const id=find([],proofs.map(p=>[p.address,p.codeHash]));
  need(pin(id),'outside reference');
  return id;
}

export function transcript(who,context,own,other,challenge,views){
  unique([context,own,other,challenge]);
  need(['body','receipts'].includes(who)&&Array.isArray(views)&&views.length===166&&views.every(pin),'views');
  return h(['caw/compare-held-books/1',who,context,own,other,challenge,views]);
}

export function openRecords(files,policy,series,reference){
  need(['canonical','retained-zero'].includes(policy)&&files.length===3,'trial');
  unique([series,reference]);
  const {blocks,batches,proofs}=unpack(files,170);
  need(blocks.size===170&&[...blocks.values(),...batches.values()].every(r=>r.length===1),
    'one complete history');
  const tip=blocks.get(170)[0].hash;
  const binding=programs(proofs,series,reference,tip);
  unique([series,reference,tip.slice(2),binding]);
  const history=allTrialViews(files,{end:170,tip,binding});
  const last=history.views.get(170);
  need(history.receipts===29&&history.views.size===166&&last.reverted===2&&last.records.size===2&&
    last.posts===3,'profile');
  transfer(history,19,20);
  const context=h(['caw/cross-archive/1',series,reference,policy]);
  const seal=h(['receipts',context,files.map(digest)]);
  const views=Array.from(history.views,([n,v])=>comparison(n,v));
  return {history,context,seal,views};
}

export function books(history,name){
  const last=history.views.get(170);
  const names=name===undefined?[...last.records.keys()].sort():[selected(history,170,name).account.tokenId];
  const accounts=names.map(id=>{
    const changes=[];
    let prev=null;
    for(const [height,v] of history.views){
      const row=v.records.get(id);
      if(!row)continue;
      const {posts,...account}=row;
      account.postIds=(posts??[]).map(p=>p.ID);
      const key=h(account);
      if(prev!==key)changes.push({height,head:v.head,account});
      prev=key;
    }
    return {changes,posts:last.records.get(id).posts??[],transfers:last.transfers.filter(t=>t.ID===id)};
  });
  const {totalCredit,totalStaked,escrow}=last.pool;
  return {accounts,finalTotals:{height:170,head:last.head,totalCredit,totalStaked,escrow,walletTokens:last.walletTokens}};
}

export function compareHeld([mode,folder,policy,series,reference,...more]){
  const count=new Map([['seal',0],['book',1],['name',1],['answer',3],['check',4]]);
  need(count.get(mode)===more.length,'arguments');
  unique([series,reference,...more]);
  const files=['blocks.ndjson','receipts.ndjson','proofs.ndjson'].map(k=>file(join(folder,k)));
  const {history,context,seal,views}=openRecords(files,policy,series,reference);
  const facts={scope:'LOCAL_RECEIPTS_ONLY',privateOutput:true,expectedExecutionPolicy:policy,blocks:170,
    views:166,receipts:29,reverts:2,names:2,posts:3,directAccountPaths:4,directProofHeight:170,
    accountStorageCompared:false,outageWitnessed:false,...flags};
  if(mode==='seal')return {...facts,seal};
  const [mine,other,challenge,answer]=more;
  need(mine===seal,'different retained history');
  if(mode==='book'||mode==='name'){
    need(!process.stdout.isTTY&&(mode!=='name'||!process.stdin.isTTY),'private I/O');
    return {...facts,...books(history,mode==='name'?selection():undefined)};
  }
  if(mode==='answer')return {...facts,answer:transcript('receipts',context,mine,other,challenge,views)};
  need(answer===transcript('body',context,other,mine,challenge,views),'different results');
  const {accounts}=books(history);
  const target=accounts.find(x=>x.transfers.some(y=>y.Block===20));
  need(target,'transferred account');
  return {...facts,executedViewDigestsMatched:166,seal,changes:target.changes.length,
    sent:transcript('receipts',context,mine,other,challenge,views),
    viewResult:h(['caw/paired-views/1',context,other,mine,challenge,views])};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(compareHeld(process.argv.slice(2)))}catch{
    console.error('INCOMPLETE. Check receipt records, program paths, replay profile, prior pins and challenge.');
    process.exitCode=2;
  }
}
