// Pure codecs for FundedWallet.sol. Neither an RPC nor a signature provider
// chooses the selector or calldata. Callers verify deployment, ownership, chain
// time and current nonce separately and authenticate the signature before use.
import {AbiCoder, Interface, MaxUint256, ZeroAddress, ZeroHash, formatEther, getAddress,
  id, keccak256, parseEther} from 'ethers';

const schema=id('FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)');
const coder=AbiCoder.defaultAbiCoder();
const abi=new Interface([
  'function register(string,uint256,uint256,uint256,bytes,bytes)',
  'function move(uint256,uint256,address,uint256,uint256,bytes,bytes)',
  'function execute((uint8,uint256,uint256,uint256,bytes32,uint256,string),uint256,uint256,bytes,bytes)'
]);
const operations=['deposit','withdraw','stake','unstake','publish','like','recaw','follow'];
// Gross and direct shares, in whole test tokens. The remainder goes to eligible stakers.
const prices=[['5000','0'],['2000','1600'],['4000','2000'],['30000','24000']];
const tiers=['1000000000000','240000000000','60000000000','6000000000','200000000','20000000','10000000','1000000'];

function check(ok,detail){
  if(!ok)throw Error('Funded authorization: '+detail);
}
function uint(value,field,zero=false){
  check(typeof value==='string' && /^(0|[1-9][0-9]{0,77})$/.test(value),'invalid '+field);
  const n=BigInt(value);
  check(n<=MaxUint256 && (zero || n>0n),'invalid '+field);
  return n;
}
function word(value){
  check(typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value) && value!==ZeroHash,'nonzero bytes32 required');
  return value;
}
function address(value){
  check(typeof value==='string' && /^0x[0-9A-Fa-f]{40}$/.test(value) && value!==ZeroAddress,'invalid address');
  return getAddress(value);
}
function account(name){
  // Same display limit as the receipt and state proof reader.
  check(typeof name==='string' && /^[a-z0-9]{1,64}$/.test(name),'invalid username');
  return id(name);
}
function fields(request,additional){
  const list=['op','name','nonce','start','end',...additional];
  check(Reflect.ownKeys(request).length===list.length &&
    list.every(k=>Object.hasOwn(request,k)),'unexpected or missing request fields');
}
const units=value=>formatEther(value).replace(/\.0$/,'')+' tCAW';

function encode(record,request){
  check(record?.chainId===11155111,'expected Sepolia');
  const domain=word(record.deploymentDomain);
  word(record.keyHash);
  const roles=['FundedWallet','CawUsernameRegistration','FundedNames','TestCaw'];
  const addresses=roles.map(role=>address(record.contracts?.[role]?.address));
  check(new Set(addresses).size===roles.length,'duplicate contract address');
  const [wallet,registry,ledger,token]=addresses;
  check(request && typeof request==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(request)) &&
    Object.values(Object.getOwnPropertyDescriptors(request)).every(d=>d.enumerable && typeof d.value==='string'),
    'expected a plain request of strings');
  const {name,op}=request;
  const key=account(name);
  const nonce=uint(request.nonce,'nonce',true);
  const start=uint(request.start,'start',true),end=uint(request.end,'end',true);
  check(start<=end && end-start<=86400n,'invalid authorization window');
  const summary=[(op==='recaw'?'reCAW':op)+' · @'+name];
  let fn,args;
  if(op==='register'){
    fields(request,['fee']);
    const fee=uint(request.fee,'fee');
    check(fee===parseEther(tiers[Math.min(8,name.length)-1]),'registration price mismatch');
    fn='register'; args=[name,fee];
    summary.push('Pay '+units(fee)+' from the funded wallet to the registration sink.',
      'The username NFT goes to '+wallet);
  }else{
    const epoch=uint(request.epoch,'epoch');
    summary.push('Ownership epoch '+epoch);
    if(op==='move'){
      fields(request,['epoch','recipient']);
      const recipient=address(request.recipient);
      check(recipient!==wallet,'unchanged owner');
      fn='move'; args=[key,epoch,recipient];
      summary.push('Transfer the NFT, available credit, stake and earnings to '+recipient,
        'You lose control of this username.');
    }else{
      const index=operations.indexOf(op);
      check(index>=0,'unsupported operation');
      fields(request,['epoch','amount',...(index===4?['body']:index>4?['target','targetEpoch']:[])]);
      const amount=uint(request.amount,'amount');
      let target=ZeroHash,targetEpoch=0n,body='';
      if(index<4){
        const route=['from the funded wallet into available credit','from available credit to the funded wallet',
          'from available credit into stake','from stake into available credit'][index];
        summary.push(units(amount)+' '+route);
      }else{
        const [fee,direct]=prices[index-4].map(n=>parseEther(n));
        check(amount===fee,'social price mismatch');
        summary.push('Spend '+units(amount)+' from available credit.',
          (direct>0n?units(direct)+' to the recipient name · ':'')+units(amount-direct)+' to eligible stakers');
        if(op==='publish'){
          body=request.body;
          check(body.length>0 && body.length<=840 && [...body].length<=420 &&
            !/[\uD800-\uDFFF]/u.test(body),'expected 1–420 Unicode scalars');
          summary.push('Public post '+JSON.stringify(body));
        }else{
          targetEpoch=uint(request.targetEpoch,'targetEpoch');
          target=op==='follow'?account(request.target):word(request.target);
          if(op==='follow')check(target!==key,'cannot follow the paying name');
          summary.push((op==='follow'?'Follow @':'Post ')+request.target,'Recipient epoch '+targetEpoch);
        }
      }
      fn='execute';args=[[index,key,epoch,amount,target,targetEpoch,body]];
    }
  }
  const method=abi.getFunction(fn);
  const operationHash=keccak256(coder.encode(['bytes4',...method.inputs.slice(0,args.length)],
    [method.selector,...args]));
  const digest=keccak256(coder.encode(
    ['bytes32','bytes32','uint256','address','address','address','address','uint256','bytes32','uint256','uint256'],
    [schema,domain,record.chainId,wallet,registry,ledger,token,nonce,operationHash,start,end]));
  summary.push('Sepolia 11155111 · funded wallet '+wallet,'Wallet nonce '+nonce,
    'Valid from '+start+' through '+end+' (Unix seconds)','The submitter pays network gas. No relay fee is authorized.');
  if(end<=8640000000000n)summary.push('Expires '+new Date(Number(end)*1000).toISOString().replace('T',' ').replace('.000Z',' UTC'));
  return {fn,args,wallet,start,end,digest,summary};
}

export function buildIntent(record,request){
  const {digest,summary}=encode(record,request);
  return {digest,summary};
}

export function packIntent(record,request,publicKey,signature){
  const {fn,args,wallet,start,end}=encode(record,request);
  check(typeof publicKey==='string' && /^0x[0-9a-f]{3904}$/.test(publicKey) &&
    keccak256(publicKey)===record.keyHash,'public key mismatch');
  check(typeof signature==='string' && /^0x[0-9a-f]{6618}$/.test(signature),'invalid ML-DSA-65 signature length');
  const data=abi.encodeFunctionData(fn,[...args,start,end,publicKey,signature]);
  return {to:wallet,data,value:'0x0'};
}
