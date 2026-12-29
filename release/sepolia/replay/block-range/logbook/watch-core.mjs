// A reference observer has neither the holders' receipts nor their storage
// queries. Re-open independent publication points without a name or a key.
// This is the local four-program exercise, never a Sepolia finality client.
import {need} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {unpack} from './recover.mjs';
import {anchor,limits,commitment,digest,bytes,encode} from './range-reader.mjs';
import {distinct} from './custody-visit.mjs';

const max=8<<20;
const hex=n=>'0x'+n.toString(16);
const fields=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom '+
  'difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas '+
  'withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot hash uncles withdrawals transactions').split(' ');
const keep=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]]));
const rows=items=>Buffer.concat(items.map(encode));
function inspect(entry){
  const {settings:opts,tip,round}=entry;
  const checked=limits(String(opts.end),opts.origin.slice(2),opts.roles);
  need(digest(opts)===digest(checked),'changed agreed inputs');
  distinct([tip,round,opts.origin.slice(2),opts.binding]);
}
function measure(entry,headers,programs){
  inspect(entry);
  need([headers,programs].every(x=>Buffer.isBuffer(x)&&x.length>0&&x.length<=max),'observation size');
  const point=anchor(entry.settings,headers,programs);
  need(point.tip==='0x'+entry.tip,'outside point disagrees');
  const reference=commitment(point,entry.round);
  const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
  return {reference,seal};
}

// Both comparison values must come back from outside the working directory.
// In the procedure, the reference comes from an independent Geth reader.
// No bytestring establishes where or from whom either was obtained.
export function recheck(w){
  const actual=measure(w,w.headers,w.programs);
  distinct([w.reference,w.seal,w.round,w.tip]);
  need(actual.reference===w.reference&&actual.seal===w.seal,'observer record changed');
  return actual;
}

function before(entry,prior){
  inspect(entry);
  if(!prior)return [];
  recheck(prior);
  const a=prior.settings,b=entry.settings;
  need(a.origin===b.origin&&a.binding===b.binding&&a.end<b.end,'wrong chain or rollback');
  distinct([a.binding,a.origin.slice(2),prior.round,prior.tip,prior.reference,prior.seal,entry.round,entry.tip]);
  const {blocks}=unpack([prior.headers],a.end);
  return Array.from({length:a.end},(_,i)=>blocks.get(i+1)[0]);
}

export function compare(entry,prior=null){
  const earlier=before(entry,prior);
  recheck(entry);
  const count=entry.settings.end;
  const {blocks}=unpack([entry.headers],count);
  // The ordered hashes are committed. RPC extras and display labels are not.
  need(earlier.every((row,i)=>blocks.get(i+1)[0].hash===row.hash),'older publication point lost');
  return {scope:'LOCAL_OBSERVER_REOPEN_ONLY',priorBlocks:earlier.length,blocks:count,
    checkedProgramProofs:prior?8:4,receiptDataRead:false,storageKeysRequested:false,
    selectedNameRequested:false,controlOfSourceProved:false,independentCustody:false,
    authenticatedOrigin:false,builderOutageProved:false,publicFinality:false,release:false};
}

export async function observe(entry,prior,rpc){
  // Validate the entire saved observation before contacting a replacement.
  const prefix=before(entry,prior);
  const {end,origin,roles}=entry.settings;
  const chain=async()=>need(await rpc('eth_chainId',[])==='0xaa36a7','unexpected local network');
  async function header(n,expected){
    const row=await rpc('eth_getBlockByNumber',[hex(n),false]);
    ordinary(row);
    need(row.number===hex(n)&&row.hash===expected,'tip or predecessor changed');
    return keep(row,fields);
  }
  await chain();
  const expected='0x'+entry.tip;
  const terminal=await header(end,expected);
  const proofs=[];
  for(const [a] of roles){
    const p=await rpc('eth_getProof',[a,[],hex(end)]);
    need(p && p.address===a&&Array.isArray(p.storageProof)&&!p.storageProof.length,'unexpected account proof');
    proofs.push(keep(p,['address','nonce','balance','storageHash','codeHash','accountProof','storageProof']));
  }
  const programs=rows(proofs);
  need(programs.length<=max,'program response budget');
  const blocks=prefix.slice();
  let parent=expected,size=rows(prefix).length;
  for(let n=end;n>prefix.length;n--){
    const row=n===end?terminal:await header(n,parent);
    size+=encode(row).length;
    need(size<=max,'header budget');
    blocks[n-1]=row;
    parent=row.parentHash;
  }
  need(parent===(prior?'0x'+prior.tip:origin),'different history at retained boundary');
  const headers=rows(blocks);
  const result=measure(entry,headers,programs);
  await header(end,expected);
  await chain();
  return {...entry,headers,programs,...result};
}
