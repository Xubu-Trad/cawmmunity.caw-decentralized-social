// A separately held observer may have seen more blocks than the reader
// can still open. Do not turn headers into payments, posts or ownership.
import {need} from '../state/trie.mjs';
import {rebuild,anchor,encode} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {distinct} from './custody-visit.mjs';
import {recheck} from './watch-core.mjs';
import {project} from './reading-model.mjs';

export function past({held,settings,round,reference},receipt,later){
  const {origin,end,binding}=settings;
  need(later.settings.origin===origin&&later.settings.binding===binding&&
    end<later.settings.end,'expected a newer observation on the same local trial');
  recheck(later);
  const earlier=anchor(settings,held[1],held[3]);
  distinct([round,reference,earlier.tip.slice(2),origin.slice(2),binding,
    later.round,later.tip,later.reference,later.seal]);
  const {blocks}=unpack([later.headers],later.settings.end);
  need(blocks.get(end)[0].hash===earlier.tip,'different retained history');
  const archive=rebuild(held,settings,round,reference);
  need(Buffer.isBuffer(receipt)&&receipt.equals(encode(archive.receipt)),'past receipt changed');
  const report={scope:'PAST_ONLY_INCOMPLETE',verifiedThrough:end,observedThrough:later.settings.end,
    unavailableFrom:end+1,missingBlocks:later.settings.end-end,latestOwnershipChecked:false,
    latestBalanceChecked:false,completeRecovery:false,independentCustody:false,
    authenticatedOrigin:false,eligibleForWitness:false,builderOutageProved:false,
    publicFinality:false,signingEnabled:false,release:false};
  function read(name){
    const v=project(archive.book,archive.byName(name),binding);
    // Explicit allowlist. No top-level amounts, undated owners, raw name,
    // transferred balances, inferred payer or usable account receipt.
    const posts=v.posts.map(({id,bookmark,name,sequence,height,index,body,photo,originalWriter,
      writerPeriod,currentHolder,currentPeriod,replyTo,reference,reactions})=>({
      id,bookmark,name,sequence,height,index,body,photo,originalWriter,writerPeriod,
      ownerAtBlock:currentHolder,periodAtBlock:currentPeriod,replyTo,reference,reactions}));
    const actions=v.actions.map(({kind,height,index,post,actor,actorHolder,actorEpoch,
      recipient,recipientAtAction,recipientEpoch,recipientNow,charge,direct,pool})=>({
      kind,height,index,post,actor,actorHolder,actorEpoch,recipient,recipientAtAction,
      recipientEpoch,recipientAtBlock:recipientNow,charge,direct,pool,network:null}));
    const changes=v.changes.map(({height,index,from,to,period})=>({height,index,from,to,period,network:null}));
    const heights=new Set([end,...[...posts,...actions,...changes].map(row=>row.height)]);
    return {schema:'caw/past-reading/1',scope:report.scope,blocks:end,
      blockTimes:[...heights].sort((a,b)=>a-b).map(n=>[n,archive.blockTimes[n-1]]),
      observedThrough:report.observedThrough,receipts:v.receipts,reverted:v.reverted,
      name:v.name,ownerAtBlock:v.owner,periodAtBlock:v.epoch,linked:false,practice:v.practice,
      posts,actions,changes};
  }
  return {report,read};
}
