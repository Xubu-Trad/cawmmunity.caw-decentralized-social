// Isolated Cancun trial only. A name is a search term. The separately
// specified end header and the audited build are the trust inputs.
import {eth,chain,need} from '../pilot/roots.mjs';
import {readLocalBlock} from '../pilot/history-reader.mjs';
import {roles,verifyFundedArtifacts} from '../funded-build.mjs';
import {encodeHeader} from '../../../integration/local-console/registration/single-post-proof.mjs';
const {AbiCoder,Interface,Transaction,concat,getBytes,getCreateAddress,keccak256,toQuantity}=eth;
const genesis='0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const empty=keccak256('0x80');
const hash=x=>typeof x==='string' && /^0x[0-9a-f]{64}$/.test(x);
export const limit=192,page=32;
export const tip=b=>({executionHash:b.hash,executionBlock:Number(b.number),stateRoot:b.stateRoot,localAnvil:true});

function header(b,n,h){
  need(hash(h)&&b?.hash===h&&hash(b.parentHash)&&hash(b.stateRoot)&&b.number===toQuantity(n)&&
    b.timestamp===toQuantity(1900000000+n)&&b.withdrawalsRoot!=null&&b.blobGasUsed!=null&&
    b.excessBlobGas!=null&&b.parentBeaconBlockRoot!=null&&b.requestsHash==null&&
    b.blockAccessListHash==null&&Array.isArray(b.transactions)&&b.transactions.length<=1,
    'Unsupported or disconnected local history');
  encodeHeader(b);
}

export async function walk(rpc,anchor){
  const {number,hash:end}=anchor;
  need(Number.isSafeInteger(number)&&number>=4&&number<=limit&&hash(end)&&
    await rpc('eth_chainId',[])===toQuantity(chain),'Unresolved chain or bounded search');
  let next=end;
  const headers=[],pages=[];
  for(let high=number;high>0;high-=page){
    const low=Math.max(1,high-page+1);
    for(let n=high;n>=low;n--){
      const b=await rpc('eth_getBlockByHash',[next,false]);
      header(b,n,next);
      headers[n]=b;
      next=b.parentHash;
    }
    pages.push([low,high]);
  }
  need(next===genesis,'Different local genesis');
  const blocks=[null];
  for(let n=1;n<=number;n++){
    const b=headers[n];
    if(!b.transactions.length){
      need(b.transactionsRoot===empty&&b.receiptsRoot===empty&&b.gasUsed==='0x0','Missing mined entries');
      blocks.push({number:n,hash:b.hash,stateRoot:b.stateRoot,entries:[]});
      continue;
    }
    // Independently require the number and hash views to agree. The original
    // reader verifies transaction identity, ordered tries, logs and gas.
    const block=await readLocalBlock(rpc,n,b.parentHash);
    need(block.hash===b.hash&&block.entries.length===1&&block.entries[0].hash===b.transactions[0],
      'Ambiguous or incomplete local block');
    blocks.push(block);
  }
  return {headers,blocks,pages};
}

export async function deployment(rpc,blocks,artifacts){
  verifyFundedArtifacts(artifacts);
  const record={chainId:chain,checkpoint:{number:4},contracts:{}};
  const head={blockHash:blocks.at(-1).hash,requireCanonical:true};
  let origin;
  for(const [i,role] of roles.entries()){
    const row=blocks[i+1],entry=row.entries[0];
    need(entry?.status==='0x1','Missing creation');
    const tx=Transaction.from(entry.txBytes);
    if(!i)origin=entry.signer;
    const {abi,evm}=artifacts[role],code='0x'+evm.bytecode.object;
    need(tx.to===null && tx.chainId===BigInt(chain)&&tx.from===origin&&tx.nonce===i&&
      tx.value===0n&&tx.data.startsWith(code),'Unrecognized creation');
    const iface=new Interface(abi);
    const args=AbiCoder.defaultAbiCoder().decode(iface.deploy.inputs,'0x'+tx.data.slice(code.length));
    need(tx.data===concat([code,iface.encodeDeploy(args)]),'Noncanonical constructor');
    if(i===1||i===2)need(args[0]===record.contracts[roles[i-1]].address,'Different contract dependency');
    if(i===3){
      need(getBytes(args[0]).length===1952&&hash(args[1])&&args[2]===record.contracts.FundedNames.address,
        'Different wallet dependency');
      record.keyHash=keccak256(args[0]);
      record.deploymentDomain=args[1];
    }
    const address=getCreateAddress({from:origin,nonce:i});
    const runtimeKeccak256=keccak256(await rpc('eth_getCode',[address,head]));
    // readAccount verifies code templates, immutable bindings and proofs
    // against this same state root before anything is returned to a user.
    record.contracts[role]={address,runtimeKeccak256};
  }
  return {record,origin};
}
