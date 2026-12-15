// Lost reference on a new device. The user chooses the exact funded wallet
// record and the name. This is historical discovery, never authorization.
import {AbiCoder,Interface,Transaction,id,keccak256} from 'ethers';
import {encodeHeader} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {collect} from '../continuity/evidence.mjs';
import {descriptor} from '../continuity/match.mjs';
import {chain,isHash,requireOk as need} from '../adapter/wallet.mjs';

const coder=AbiCoder.defaultAbiCoder();
const schema=id('FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)');
const api=new Interface([
  'function register(string,uint256,uint256,uint256,bytes,bytes)',
  'function move(uint256,uint256,address,uint256,uint256,bytes,bytes)',
  'function execute((uint8,uint256,uint256,uint256,bytes32,uint256,string),uint256,uint256,bytes,bytes)'
]);

// A search key only. A getter, log or calldata alone is not evidence that a
// name belongs to anyone or that an authorization succeeded.
async function candidate(bytes,record,parent,rpc,name){
  const {FundedWallet:w,CawUsernameRegistration:r,FundedNames:l,TestCaw:t}=record.contracts;
  const tx=Transaction.from(bytes);
  if(!tx.isSigned() || tx.to!==w.address || tx.value!==0n || tx.chainId!==11155111n)return;
  const parsed=api.parseTransaction({data:tx.data});
  if(!parsed)return;
  const {fragment,args}=parsed;
  if(parsed.name==='register'){
    if(args[0]!==name)return;
  }else if((parsed.name==='move'?args[0]:args[0][1])!==BigInt(id(name)))return;
  const [start,end,key]=args.slice(-4);
  if(keccak256(key)!==record.keyHash)return;
  const before={executionHash:parent.hash,executionBlock:Number(parent.number),stateRoot:parent.stateRoot,localAnvil:true};
  const nonce=await proveSlots(before,rpc,w.address.toLowerCase(),w.runtimeKeccak256,[word(0)]);
  const operation=keccak256(coder.encode(['bytes4',...fragment.inputs.slice(0,-4)],
    [fragment.selector,...args.slice(0,-4)]));
  return keccak256(coder.encode(
    ['bytes32','bytes32','uint256','address','address','address','address','uint256','bytes32','uint256','uint256'],
    [schema,record.deploymentDomain,record.chainId,w.address,r.address,l.address,t.address,nonce(word(0)),operation,start,end]));
}
export async function rediscover({rpc,record,name}){
  need(/^[a-z0-9]{1,64}$/.test(name) && await rpc('eth_chainId',[])===chain,'Name and test network required');
  const boundary=record.checkpoint.number;
  need(Number.isSafeInteger(boundary)&&boundary>0,'Deployment checkpoint required');
  const known=descriptor(record);
  const head=await rpc('eth_getBlockByNumber',['latest',false]);
  let b=head;
  encodeHeader(head);
  for(let distance=0;distance<64 && Number(b.number)>boundary;distance++){
    const parent=await rpc('eth_getBlockByHash',[b.parentHash,false]);
    encodeHeader(parent);
    need(parent.hash===b.parentHash&&BigInt(parent.number)+1n===BigInt(b.number)&&
      Array.isArray(b.transactions)&&b.transactions.length<=32,'Local search range');
    for(const hash of [...b.transactions].reverse()){
      need(isHash(hash),'Transaction reference');
      const bytes=await rpc('eth_getRawTransactionByHash',[hash]);
      need(keccak256(bytes)===hash,'Transaction bytes');
      const digest=await candidate(bytes,known,parent,rpc,name);
      if(!digest)continue;
      const receipt=await rpc('eth_getTransactionReceipt',[hash]);
      // Refuse an ambiguous failed attempt. Absence or a revert is never
      // conclusive proof that a different attempt did not succeed.
      need(receipt?.status==='0x1','No unambiguous recent match');
      const {report}=await collect({record:known,rpc,digest,anchor:head.hash});
      need(report.txHash===hash && report.blockHash===b.hash && report.reports[0].name===name &&
        await rpc('eth_chainId',[])===chain,'Result changed');
      return {kind:'intent',digest,hash:report.blockHash,tx:hash,block:report.block,reports:report.reports};
    }
    b=parent;
  }
  throw Error('No verified name match in the local window');
}
