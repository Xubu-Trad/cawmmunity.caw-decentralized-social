// Public, unrelated test contracts, retained as a control. The Community.CAW
// replay never consumes these entries. Name selection is entirely offline.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {closeSync,constants,fstatSync,openSync,readSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {l1,l2,profile,ethereumLedger,baseLedger,ids,profileKeys,l1Keys,l2Keys,
  mapping,names,word} from './pins.mjs';

const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const sha=s=>createHash('sha256').update(s).digest('hex');
export function plain(file){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const st=fstatSync(fd);
    assert(st.isFile()&&st.size>0&&st.size<=(1<<20),'file bounds');
    const raw=Buffer.alloc(st.size);
    let cursor=0;
    while(cursor<raw.length){
      const n=readSync(fd,raw,cursor,raw.length-cursor,null);
      assert(n>0);
      cursor+=n;
    }
    assert.equal(readSync(fd,Buffer.alloc(1),0,1,null),0);
    return parseBoundedJson(decoder.decode(raw));
  }finally{closeSync(fd)}
}
export function checkBatch(proof,target,root,keys){
  assert(proof.address===target.address&&proof.codeHash===target.code,'program');
  assert(Array.isArray(proof.storageProof)&&proof.storageProof.length===keys.length,'slot count');
  assert(keys.length>0 && keys.length<=96);
  const values=[];
  // Preserve the existing proof reader's 16-key bound and pair each key with
  // exactly one path. Require deterministic request order for this format.
  for(let offset=0;offset<keys.length;offset+=16){
    const fields=proof.storageProof.slice(offset,offset+16);
    const requested=keys.slice(offset,offset+16);
    assert(fields.every((f,i)=>f.key===requested[i]),'key order');
    const packet={...proof,storageProof:fields};
    const checked=inspectEthereumStateProof(packet,
      {stateRoot:root,address:target.address,storageKeys:requested});
    assert(checked.accountExists && checked.codeHash===target.code,'contract membership');
    for(const f of checked.storage)values.push([f.key,word(f.value)]);
  }
  return values;
}

function short(s){
  const b=Buffer.from(s.slice(2),'hex');
  const n=b[31]/2;
  assert(Number.isInteger(n)&&n<=31&&b.subarray(n,31).every(x=>x===0),'short strings only');
  const name=decoder.decode(b.subarray(0,n));
  assert(!/\p{C}/u.test(name),'printable name');
  return name;
}
function owner(s){
  assert(BigInt(s)<1n<<160n);
  return '0x'+s.slice(-40);
}
function amount(v,id){
  const shares=BigInt(v.get(mapping(id,12)));
  const multiplier=BigInt(v.get(word(13)));
  const precision=BigInt(v.get(word(14)));
  assert(precision>0n && multiplier>0n && shares*multiplier<1n<<256n,'balance arithmetic');
  return {shares:shares.toString(),units:(shares*multiplier/precision).toString()};
}

export function unpack(P,A,B){
  assert(BigInt(P.get(word(8)))===BigInt(ids.length)&&P.get(word(8))===P.get(word(15)),'inventory');
  const records=ids.map(id=>{
    const name=short(P.get(names(id))), holder=owner(P.get(mapping(id,2)));
    assert(name.length && BigInt(holder)!==0n,'empty profile');
    const mirror=short(B.get(mapping(id,7))), ledgerHolder=owner(B.get(mapping(id,6)));
    return {id,name,holder,ethereum:amount(A,id),mirror,ledgerHolder,base:amount(B,id),
      sameName:mirror===name,sameOwner:ledgerHolder===holder};
  });
  assert(new Set(records.map(r=>r.name)).size===ids.length,'ambiguous profile');
  return records;
}

export function load(folder){
  return inventory(s=>plain(resolve(folder,s+'.json')),l1,l2);
}

// Keep the historical three-header reader unchanged. The optional time-matched
// control also supplies the previous Base header so Geth can verify the edge.
export function inventory(read,l1,l2,previous){
  const headers=['ethereum','base','second'].map(c=>read(c+'-header'));
  verifySepoliaHeader(headers[0],{number:l1.height,hash:l1.hash,now:l1.timestamp,maxAgeSeconds:0,maxFutureSeconds:0});
  for(const [i,h] of headers.entries()){
    const p=i?l2:l1;
    assert(h.hash===p.hash&&h.stateRoot===p.root&&BigInt(h.number)===BigInt(p.height)&&
      BigInt(h.timestamp)===BigInt(p.timestamp),'external header');
  }
  const proofs=[], groups=[];
  for(const [prefix,root,target,keys,width] of [
    ['ethereum',l1.root,profile,profileKeys,18],['ledger',l1.root,ethereumLedger,l1Keys,79],
    ['base',l2.root,baseLedger,l2Keys,20]
  ]){
    const fields=[];
    for(let i=0;i<keys.length;i+=width){
      const proof=read(prefix+'-range-'+i);
      fields.push(...checkBatch(proof,target,root,keys.slice(i,i+width)));
      proofs.push(proof);
    }
    const table=new Map(fields);
    assert(table.size===keys.length);
    groups.push(table);
  }
  if(previous!==undefined) {
    assert.equal(l1.timestamp,l2.timestamp,'time skew');
    assert.equal(headers[1].parentHash,previous.hash,'parent hash');
    assert.equal(headers[2].parentHash,previous.hash,'second parent');
    assert.equal(Number(previous.number),l2.height-1,'parent height');
    assert(Number(previous.timestamp)<l2.timestamp,'not first block in second');
    headers.push(previous);
  }
  return {headers,proofs,groups};
}
export function inspect(folder,engine){
  return replay(load(folder),engine,l1,l2);
}

export function replay({headers,proofs,groups},engine,l1,l2){
  assert(headers.length===3 || headers.length===4);
  const slots=groups.reduce((n,m)=>n+m.size,0);
  const records=unpack(...groups);
  const lines=groups.flatMap(g=>Array.from(g,([key,value])=>key+' '+value+'\n')).join('');
  const digest=sha(lines);
  const args=headers.length===4?['--matched',l1.hash,l2.hash]:[];
  const raw=execFileSync(resolve(engine),args,{env:{},input:JSON.stringify({headers,proofs}),
    timeout:30000,maxBuffer:4096,killSignal:'SIGKILL',stdio:['pipe','pipe','pipe']});
  assert.equal(raw.toString(),digest+'\n','Geth must reproduce all header and trie commitments');
  const count=fn=>records.filter(fn).length;
  const report={scope:'EXTERNAL_TESTNET_STORAGE_CONTROL_ONLY',
    ethereum:l1,base:l2,profiles:records.length,proofBatches:proofs.length,slots,
    sha256OfCheckedSlotPairs:digest,readers:['JavaScript','Geth'],
    ethereumLedgerWithShares:count(r=>r.ethereum.shares!=='0'),
    baseLedgerWithShares:count(r=>r.base.shares!=='0'),
    baseLedgerWithUnits:count(r=>r.base.units!=='0'),
    emptyBaseNames:count(r=>r.mirror===''),emptyBaseHolders:count(r=>BigInt(r.ledgerHolder)===0n),
    matchingNames:count(r=>r.sameName),matchingOwners:count(r=>r.sameOwner),
    positiveWithMatchingNameAndOwner:count(r=>r.sameName&&r.sameOwner&&r.base.units!=='0'),
    observationGapSeconds:l2.timestamp-l1.timestamp,
    baseConsensusFinalityProved:false,crossChainOwnershipProved:false,
    communityCawHistoryRecovered:false,independentFundedCustody:false,authorityRestored:false};
  return {report,records};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [folder,engine,query,...extra]=process.argv.slice(2);
    assert(!extra.length&&(!query||query==='--name-stdin'));
    const {report,records}=inspect(folder,engine);
    if(query){
      const buf=Buffer.alloc(35);
      let n=0;
      while(n<buf.length){
        const got=readSync(0,buf,n,buf.length-n,null);
        if(!got)break;
        n+=got;
      }
      assert(n>0&&n<buf.length);
      const name=decoder.decode(buf.subarray(0,n)).replace(/\r?\n$/,'');
      const selected=records.find(r=>r.name===name);
      assert(selected,'no exact match');
      report.selected=selected;
    }
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. read.mjs SNAPSHOT GETH_CHECK [--name-stdin]');
    process.exitCode=1;
  }
}
