// Bounded Gloas sync committee rotation on Sepolia. The trusted root is always a separate input.
// https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/light-client/sync-protocol.md
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {verifySepoliaHeader} from './headers.mjs';
const require = createRequire(new URL('../../../integration/local-console/package.json',import.meta.url));
const {bls12_381:bls} = require('@noble/curves/bls12-381');
const genesis = 1655733600;
const validators = '0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078';
const zero = Buffer.alloc(32);
const hash = (a,b)=>createHash('sha256').update(a).update(b).digest();
const hex = b=>'0x'+b.toString('hex');
function check(ok,reason) {
  if (!ok) throw Error('Sepolia light client: '+reason);
}
function bytes(value,n=32) {
  check(typeof value==='string' && value.length===2*n+2 && /^0x[0-9a-f]+$/.test(value),'hex');
  return Buffer.from(value.slice(2),'hex');
}
function number(v) {
  check(typeof v==='string' && /^(0|[1-9][0-9]{0,15})$/.test(v) && Number.isSafeInteger(+v),'integer');
  return +v;
}
function chunk(v) {
  const out=Buffer.alloc(32);
  out.writeBigUInt64LE(BigInt(number(v)));
  return out;
}
function tree(nodes) {
  while(nodes.length>1) {
    const next=[];
    for(let i=0;i<nodes.length;i+=2) next.push(hash(nodes[i],nodes[i+1]));
    nodes=next;
  }
  return nodes[0];
}
function prove(leaf,index,branch,root,reason) {
  check(Array.isArray(branch) && branch.length===Math.floor(Math.log2(index)),reason);
  for(const sibling of branch) {
    const node=bytes(sibling);
    leaf=index%2===1 ? hash(node,leaf) : hash(leaf,node);
    index>>=1;
  }
  check(index===1 && hex(leaf)===root,reason);
}
function beacon(h) {
  const b=h.beacon;
  check(number(b.slot)>=353024*32,'before Gloas');
  // Gloas commits to the parent execution block hash in the signed bid.
  prove(bytes(h.execution_block_hash),2856,h.execution_branch,b.body_root,'execution branch');
  return tree([chunk(b.slot),chunk(b.proposer_index),bytes(b.parent_root),bytes(b.state_root),
    bytes(b.body_root),zero,zero,zero]);
}
function keyRoot(pk) {
  return hash(pk.subarray(0,32),Buffer.concat([pk.subarray(32),Buffer.alloc(16)]));
}

const period = slot => Math.floor(slot/8192);
function committeeKeys(c,index,branch,state) {
  check(Array.isArray(c.pubkeys) && c.pubkeys.length===512,'committee size');
  const keys=c.pubkeys.map(k=>bytes(k,48));
  const committee=hash(tree(keys.map(keyRoot)),keyRoot(bytes(c.aggregate_pubkey,48)));
  prove(committee,index,branch,state,'committee branch');
  return keys;
}

// A transition needs a full update from the outgoing committee, never a
// replacement committee supplied by the server without a signed state proof.
function signed(record,keys,expected,now) {
  check(record.version==='gloas','unsupported fork');
  const u=record.data;
  const sig=number(u.signature_slot), att=number(u.attested_header.beacon.slot);
  const fin=number(u.finalized_header.beacon.slot);
  check(fin<=att && att<sig,'slot order');
  check(genesis+sig*12<=now,'time window');
  check(period(sig)===expected && period(att)===expected && period(fin)===expected,'committee period');
  const attested=beacon(u.attested_header), finalized=beacon(u.finalized_header);
  prove(finalized,735,u.finality_branch,u.attested_header.beacon.state_root,'finality branch');

  const bits=bytes(u.sync_aggregate.sync_committee_bits,64);
  const voters=keys.filter((_,i)=>bits[i>>3] & (1<<(i%8)));
  check(voters.length*3>=512*2,'insufficient participation');
  // DOMAIN_SYNC_COMMITTEE and Sepolia Gloas version at signature_slot - 1.
  const forkData=hash(Buffer.concat([bytes('0x90000076',4),Buffer.alloc(28)]),bytes(validators));
  const domain=Buffer.concat([bytes('0x07000000',4),forkData.subarray(0,28)]);
  const signature=bytes(u.sync_aggregate.sync_committee_signature,96);
  const publicKey=bls.aggregatePublicKeys(voters);
  check(bls.verify(signature,hash(attested,domain),publicKey,
    {DST:'BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_'}),'committee signature');

  return {sig,att,fin,participants:voters.length,finalized:hex(finalized)};
}

export function verifyFinality(trustedRoot,{bootstrap,update,execution,transitions=[]},now) {
  bytes(trustedRoot);
  check(Number.isSafeInteger(now),'time window');
  check(bootstrap.version==='gloas','unsupported fork');
  const start=bootstrap.data;
  const base=number(start.header.beacon.slot);
  check(hex(beacon(start.header))===trustedRoot,'trusted root');
  let keys=committeeKeys(start.current_sync_committee,2945,start.current_sync_committee_branch,start.header.beacon.state_root);
  const first=period(base);
  const u=update.data;
  const count=period(number(u.signature_slot))-first;
  check(Array.isArray(transitions) && count>=0 && count<=2 && transitions.length===count,'transition count');
  const rotations=[];
  for(let i=0;i<count;i++) {
    const step=transitions[i], t=step.data;
    const proof=signed(step,keys,first+i,now);
    check(proof.fin>=base && (proof.fin!==base || proof.finalized===trustedRoot),'transition checkpoint');
    keys=committeeKeys(t.next_sync_committee,2946,t.next_sync_committee_branch,t.attested_header.beacon.state_root);
    rotations.push({from:first+i,to:first+i+1,signatureSlot:proof.sig,participants:proof.participants,
      finalizedSlot:proof.fin,finalizedRoot:proof.finalized});
  }
  const {sig,att,fin,participants,finalized}=signed(update,keys,first+count,now);
  check(fin>base,'slot order');
  check(now-(genesis+fin*12)<=3600,'time window');
  const block=verifySepoliaHeader(execution,{now,hash:u.finalized_header.execution_block_hash,maxAgeSeconds:7200});
  check(block.timestamp<genesis+fin*12,'execution parent time');
  return {chainId:11155111,trustedRoot,bootstrapSlot:base,signatureSlot:sig,attestedSlot:att,
    rotations,participants,committeeSize:512,finalizedSlot:fin,finalizedBeaconRoot:finalized,
    executionBlock:block.number,executionHash:block.hash,committeeSignatureVerified:true,
    lightClientFinalityRelativeToRoot:true,initialTrustEstablished:false,executionReplayed:false,
    deploymentEnabled:false};
}
