// Test-only simulated header lineage. No consensus signatures or EVM run.
import {keccak256Hex} from '../../../../../reference/keccak256.mjs';
import {tree} from '../../beacon/header.mjs';
import {genesis,network,stamp} from './parent-line.mjs';
import {shape} from './payload-line.mjs';

// Independent fixture encoding. The production verifier only consumes the
// resulting ordinary header fields and the externally supplied hash.
const hex=n=>n.toString(16);
const q=n=>'0x'+hex(n);
const word=c=>'0x'+c.repeat(64);
function even(n){
  const s=hex(n);
  return s.length%2?'0'+s:s;
}
function enc(s,base=128){
  const n=s.length/2;
  if(base===128&&n===1&&parseInt(s,16)<128)return s;
  if(n<=55)return hex(base+n)+s;
  const len=even(n);
  return hex(base+55+len.length/2)+len+s;
}
export function rehash(b){
  const num=k=>BigInt(b[k])?even(BigInt(b[k])):'';
  const fixed=k=>b[k].slice(2);
  const list=['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot',
    'receiptsRoot','logsBloom'].map(fixed)
    .concat(['difficulty','number','gasLimit','gasUsed','timestamp'].map(num),
      ['extraData','mixHash','nonce'].map(fixed),num('baseFeePerGas'),fixed('withdrawalsRoot'),
      num('blobGasUsed'),num('excessBlobGas'),fixed('parentBeaconBlockRoot'),
      fixed('requestsHash'),fixed('blockAccessListHash'),num('slotNumber'));
  return keccak256Hex('0x'+enc(list.map(s=>enc(s)).join(''),192));
}

export function sample(base,thin=false){
  const start=1450*8192-224,end=start+256,now=stamp(end)+950;
  let parent=word('a'),hash=word('b'),height=12400000;
  const beacon=[],blocks=[],bySlot=new Map(),payload=new Map();
  for(let i=0;i<=256;++i){
    if([1,10,82,121].includes(i))continue;
    const slot=start+i;
    const message={slot:String(slot),proposer_index:'6',parent_root:parent,
      state_root:word('1'),body_root:word('5')};
    parent=tree(message);
    bySlot.set(i,parent);
    beacon.push({execution_optimistic:false,finalized:true,
      data:{canonical:true,root:parent,header:{message,signature:'0x'+'00'.repeat(96)}}});
    if(i<63||i>255||[89,165].includes(i))continue;
    if(thin&&![63,64,100,159,160,200,247,255].includes(i))continue;
    const b={...base,number:q(++height),parentHash:hash,timestamp:q(stamp(slot)),slotNumber:q(slot),
      parentBeaconBlockRoot:message.parent_root,stateRoot:word('2')};
    b.hash=hash=rehash(b);
    blocks.push(b);
    payload.set(i,b);
  }
  blocks.reverse();beacon.reverse();
  function point(i){
    const b=payload.get(i+63);
    return {slot:start+i,root:bySlot.get(i),finalized:start+i+64,signedRoot:bySlot.get(i+64),
      height:Number(b.number),hash:b.hash};
  }
  const older=[point(0),point(96)],p={...point(192),stateRoot:blocks[0].stateRoot,expires:stamp(end)+1795};
  const current={point:p,mode:'cold-starts',error:5,at:now-55,comparedAt:[now-58,now-55],
    tip:{slot:end,root:parent,height:p.height,hash:p.hash,stateRoot:p.stateRoot}};
  const parents=['a','b'].map((side,i)=>({schema:'caw/sepolia/parent-line/1',side,network,
    genesis:{data:genesis},began:now-37+i,at:now-20+i,headers:beacon,last:beacon[0]}));
  const copies=['a','b'].map((side,i)=>({meta:{schema:shape,side,network,
    count:blocks.length,began:now-34+i,at:now-12+i},blocks:structuredClone(blocks)}));
  return {older,current,parents,copies,blocks,now};
}
