// One local view built only after the complete receipt, storage and archive
// comparisons. No partial feed on an incomplete ledger. Optional pictures
// and saved pointers are disposable and can fail independently.
import {need} from '../state/trie.mjs';
import {threadIndex} from '../../../../../integration/local-console/registration/threads.mjs';
import {decodePhoto} from '../../../../../integration/local-console/registration/post-media.mjs';

const starts=/^↳ (0x[0-9a-f]{64})\n(?=[\s\S])/u;
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const q=x=>typeof x==='string'&&/^0x[0-9a-f]{64}$/.test(x);
function delivered(network){
  if(!network)return null;
  const {hash,networkPayer,networkChargeWei,gasUsed,priceWei}=network;
  return {hash,networkPayer,networkChargeWei,gasUsed,priceWei};
}

// Internal adapter, not a JSON import. Both arguments originate from the
// same fresh execution of rebuild or associated inside the reader room.
export function project(history,selection,binding){
  const {accounts,events,report}=history;
  const {account,activity:t}=selection;
  const linked=report.transactionAssociation===true;
  const owners=new Map(accounts.map(a=>[a.tokenId,a]));
  need(/^[0-9a-f]{64}$/.test(binding)&&report.terminalValuesCompared===true&&
    report.completeReceiptHistoryCompared===true&&report.independentCustody===false&&
    report.eligibleForWitness===false&&report.signingEnabled===false&&report.transactionReplay===false&&
    exact(selection.report,report)&&exact(owners.get(account.tokenId),account)&&
    report.names===owners.size&&report.names===accounts.length&&events.length===report.actions&&
    t.token===account.tokenId&&t.holderAtView===account.owner&&t.epochAtView===account.Epoch&&
    t.credit===account.Credit&&t.stake===account.Stake&&t.earnedDirect===account.Direct&&
    t.rewards===account.Rewards&&t.pending===account.Pending,'selection is inconsistent');
  const published=new Map(),posts=new Map(),world=[],relations=new Map();
  const own=account.tokenId,include=new Set();
  const received=[],outgoing=[];
  for(const a of accounts)for(const item of a.posts??[]){
    need(!posts.has(item.ID)&&q(item.ID),'duplicate post');
    posts.set(item.ID,{a,item,credits:[]});
  }
  need(posts.size===report.posts,'post count');
  if(linked)need(report.signaturesChecked===report.receiptCount&&report.bodyBlocks===report.blocks&&
    history.network.length===report.receiptCount,'receipt association');
  let last;
  const seen=new Set();
  for(const e of events){
    const {height,receiptIndex:index,actor,recipient,post,blockHash}=e;
    need(owners.has(actor)&&q(blockHash)&&height<=report.blocks&&
      (!last||last.height<height||last.height===height&&last.receiptIndex<index)&&
      BigInt(e.charge)===BigInt(e.direct)+BigInt(e.pool),'event order or allocation');
    last=e;
    if(actor===own)outgoing.unshift(e);
    if(recipient===own)received.unshift(e);
    if(post&&(actor===own||recipient===own))include.add(post);
    if(linked){
      need(q(e.network?.hash)&&e.network.ok===true&&e.network.block===blockHash&&
        e.network.height===height&&e.network.index===index&&!seen.has(e.network.hash),'event packet');
      seen.add(e.network.hash);
    }else need(!e.network,'unassociated event');
    if(e.kind==='publish'){
      const item=posts.get(post);
      need(item&&actor===item.a.tokenId&&item.item.Block===height&&item.item.Writer===e.actorHolder&&
        item.item.Epoch===e.actorEpoch&&!item.publication&&recipient===null,'publication identity');
      item.publication=e;
      published.set(post,item);
      if(linked){
        relations.set(e.network.hash,post);
        world.push({height,index,post:{kind:'post',hash:e.network.hash,body:item.item.Body}});
      }
    }else{
      need(owners.has(recipient)&&actor!==recipient&&e.recipientHolder&&e.recipientEpoch,'recipient');
      if(e.kind==='follow'){need(post===null,'follow identity');continue}
      const target=published.get(post);
      need(['like','recaw'].includes(e.kind)&&target?.a.tokenId===recipient,'target missing');
      target.credits.push(e);
    }
  }
  need(published.size===posts.size&&exact(t.incoming,received)&&exact(t.outgoing,outgoing)&&
    t.posts.length===include.size&&t.posts.every(p=>include.has(p.ID)&&p.Body===posts.get(p.ID).item.Body)&&
    exact(selection.changes,history.changes.filter(x=>x.token===own)),'incomplete activity');
  const threads=threadIndex(world).byHash;
  // A signed reply points at the outer transaction, never a display label.
  // Resolve before filtering. Preserve unresolved text and never guess.
  const rows=[];
  for(const id of include){
    const {a,item,publication:e,credits}=posts.get(id);
    const reply=starts.exec(item.Body);
    const thread=linked?threads.get(e.network.hash):undefined;
    const target=thread?.parent&&relations.get(thread.parent);
    if(target)include.add(target);
    const photo=decodePhoto(thread?.text??item.Body);
    rows.push({id,bookmark:['caw1',binding,e.blockHash,id].join('/'),name:a.tokenId,
      sequence:item.Sequence,height:e.height,index:e.receiptIndex,body:photo.text,photo:photo.hash??null,
      originalWriter:item.Writer,writerPeriod:item.Epoch,currentHolder:a.owner,currentPeriod:a.Epoch,
      replyTo:target||null,reference:!reply?'none':!linked?'unchecked':target?'linked':'missing',
      reactions:credits.length});
  }
  rows.sort((a,b)=>b.sequence-a.sequence);
  // Cumulative earnings and pending are not added to credit.
  const {Credit,Stake,Direct,Rewards,Pending,Epoch}=account;
  const actions=events.filter(e=>e.actor===own||e.recipient===own).reverse().map(e=>({
    kind:e.kind,height:e.height,index:e.receiptIndex,post:e.post,
    actor:e.actor,actorHolder:e.actorHolder,actorEpoch:e.actorEpoch,
    recipient:e.recipient,recipientAtAction:e.recipientHolder,recipientEpoch:e.recipientEpoch,
    recipientNow:e.recipient?owners.get(e.recipient).owner:null,charge:e.charge,direct:e.direct,
    pool:e.pool,network:delivered(e.network)
  }));
  const changes=selection.changes.map(e=>({height:e.height,index:e.index,from:e.from,to:e.to,
    period:e.epoch,credit:e.credit,stake:e.stake,network:delivered(e.network)})).reverse();
  return {schema:'caw/private-reading/1',blocks:report.blocks,receipts:report.receiptCount,
    reverted:report.reverted,linked,practice:report.scope==='DERIVED_PRACTICE_ONLY',owner:account.owner,
    ...(report.checkedStorageHeights?{checked:report.checkedStorageHeights,storage:report.storagePolicy}:{}),
    name:own,epoch:Epoch,credit:Credit,stake:Stake,direct:Direct,rewards:Rewards,pending:Pending,
    posts:rows,actions,changes};
}
