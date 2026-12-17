// Offline receiver. Read only a historical view. No execution, signatures,
// provider-reported quantities, receipt feed, application DB or network code.
import {createHash} from 'node:crypto';
import {openFragments} from '../../fragments/store.mjs';
import {need,tuple,data,word,concat,mapping,table,chain,hash} from './trie.mjs';

const SCHEMA='caw/local-storage/1', mask=(1n<<128n)-1n;
const sha=b=>createHash('sha256').update(b).digest('hex');
const quantity=v=>v.toString(10);
function address(n) {
  need(n>0n&&n<1n<<160n,'owner');
  return '0x'+n.toString(16).padStart(40,'0');
}

export function verifyRoles(pairs,binding) {
  need(tuple(pairs,4)&&typeof binding==='string'&&/^[0-9a-f]{64}$/.test(binding),'program pin');
  for(const entry of pairs){
    need(tuple(entry,2),'program');
    data(entry[0],20);data(entry[1],32);
    need(entry[1]!==hash(Buffer.alloc(0)),'missing code');
  }
  need(new Set(pairs.map(p=>p[0])).size===4&&sha(JSON.stringify([SCHEMA,pairs]))===binding,'program order');
}

export function accountsAt(root,nodes,accounts,binding) {
  need(tuple(accounts,4),'program count');
  verifyRoles(accounts.map(row=>{need(tuple(row,3),'program');return row.slice(0,2);}),binding);
  need(Array.isArray(nodes)&&nodes.length>0&&nodes.length<=260&&nodes.every((n,i)=>
    typeof n==='string'&&n.length<=2050&&(i===0||nodes[i-1]<n)),'account nodes');
  const db=openFragments([{nodes,code:[]}]);
  const used=new Set();
  const result=accounts.map(([addr,code,cells])=>{
    const {exists,proof}=db.proofOnly(root,addr);
    need(exists&&proof.codeHash===code,'program membership');
    for(const n of proof.accountProof)used.add(n);
    const {get,root:computed}=table(cells);
    need(computed===proof.storageHash,'storage root');
    return get;
  });
  need(used.size===nodes.length&&nodes.every(n=>used.has(n)),'unused account nodes');
  return result;
}

// Enumerate only after the index and depth have been checked. A complete
// reward route is deterministic even before its weights arrive.
export function rewardKeys(depth,index) {
  need(depth>=0n&&depth<=64n&&index>=0n&&index<(1n<<depth),'reward tree');
  const key=(level,pos)=>data(hash(concat(word(pos),mapping(word(level),9n))),32);
  const nodes=[];
  for(let level=depth;level>0n;level--){
    const parent=key(level,index>>level);
    const remainder=word(BigInt('0x'+parent.toString('hex'))+1n);
    const child=index>>(level-1n);
    const left=key(level-1n,child&~1n);
    nodes.push({parent,remainder,child,left});
  }
  return {nodes,leaf:key(0n,index)};
}
export function pendingAt(get,token,stake) {
  if(!stake)return 0n;
  const depth=get(word(10n)),index=get(mapping(token,8n));
  const route=rewardKeys(depth,index);
  let carry=0n;
  for(const node of route.nodes){
    const record=get(node.parent),weight=record&mask;
    const remainder=get(node.remainder)&mask;
    const child=node.child,left=get(node.left)&mask;
    need(remainder<weight&&left<=weight,'weights');
    carry+=record>>128n;
    const share=(carry*left+remainder)/weight;
    carry=(child&1n)?carry-share:share;
  }
  const leaf=get(route.leaf);
  need((leaf&mask)===stake,'stake leaf');
  return carry+(leaf>>128n);
}

function publication(entry,i,pool,contract) {
  need(tuple(entry,3),'post fields');
  const [token,epoch,body]=entry;
  data(token,32);
  need(typeof epoch==='string'&&/^[1-9][0-9]{0,77}$/.test(epoch),'post epoch');
  need(typeof body==='string'&&Buffer.byteLength(body)<=8192&&Buffer.from(body).toString()===body,'post text');
  const id=hash(concat(word(11155111n),word(BigInt(contract)),word(BigInt(i+1)),
    data(token,32),word(BigInt(epoch)),data(hash(Buffer.from(body)),32)));
  const start=BigInt('0x'+mapping(data(id,32),12n).toString('hex'));
  need(pool(word(start))===BigInt(token)&&pool(word(start+2n))===BigInt(epoch),'post commitment');
  const writer=address(pool(word(start+1n)));
  return {id,writer,token,epoch,body};
}

function postsAt(entries,pool,contract,selected) {
  need(Array.isArray(entries)&&entries.length<=2048&&BigInt(entries.length)===pool(word(11n)),
    'publication count');
  const found=[];
  for(const [i,entry] of entries.entries()){
    const {id,writer,token,epoch,body}=publication(entry,i,pool,contract);
    if(token===selected)found.push({ID:id,Sequence:i+1,Writer:writer,Epoch:epoch,Body:body});
  }
  return found.length?found:null;
}

// Pure accounting shared by the complete and holdings-only readers. The
// supplied getters must be proven under the same independently supplied pin.
// Missing values in a sparse proof must throw, never default to zero.
export function holding(getters,accounts,name) {
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name),'selection');
  return holdingById(getters,accounts,hash(Buffer.from(name)));
}

// Bulk comparison uses the IDs in the independently reconstructed receipts.
export function holdingById([asset,registry,pool,wallet],accounts,tokenId) {
  const token=data(tokenId,32);
  const owner=address(registry(mapping(token,2n))),epoch=registry(mapping(token,8n));
  need(epoch>0n,'unregistered');
  const stake=pool(mapping(token,2n)),pending=pendingAt(pool,token,stake);
  const credit=pool(mapping(token,1n))+pending;
  const balance=addr=>asset(mapping(word(BigInt(addr)),0n));
  const total=pool(word(5n)),staked=pool(word(6n)),escrow=balance(accounts[2][0]);
  need(total>=credit&&staked>=stake&&escrow>=total+staked,'pool coverage');
  return {
    account:{tokenId,owner,Epoch:quantity(epoch),Credit:quantity(credit),Stake:quantity(stake),
      Direct:quantity(pool(mapping(token,3n))),Rewards:quantity(pool(mapping(token,4n))+pending),
      Pending:quantity(pending)},
    pool:{totalCredit:quantity(total),totalStaked:quantity(staked),escrow:quantity(escrow)},
    walletNonce:quantity(wallet(word(0n))),walletTokens:quantity(balance(accounts[3][0])),
  };
}

export function readState(raw,{point,end,tip,binding,name}) {
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8*1024*1024,'file bound');
  // Arrays contain only strings and nested arrays. Re-encoding catches
  // noncanonical representations, invalid Unicode and trailing content.
  const packet=JSON.parse(raw.toString('utf8'));
  need(tuple(packet,5)&&packet[0]===SCHEMA&&Buffer.from(JSON.stringify(packet)+'\n').equals(raw),'packet');
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name),'selection');
  const [,headers,nodes,accounts,entries]=packet;
  const root=chain(headers,point,end,tip);
  const [asset,registry,pool,wallet]=accountsAt(root,nodes,accounts,binding);
  const values=holding([asset,registry,pool,wallet],accounts,name);
  const posts=postsAt(entries,pool,accounts[2][0],values.account.tokenId);
  return {
    scope:'LOCAL_STORAGE_MEMBERSHIP_ONLY',point,end,headers:headers.length,
    ...values,account:{...values.account,posts},
    proofs:4,checkedPublications:entries.length,accountHistoryComplete:false,
    operatorIndependenceProved:false,tipAuthenticationEstablished:false,transactionReplay:false,
    signingAuthorityRecovered:false,publicFinality:false,
  };
}

// Restore the exact state packet from separate sources before a name is
// requested. A failing candidate never becomes a default balance or post.
export function restoreFrame(headers,copies,posts,{point,end,tip,binding}) {
  const root=chain(headers,point,end,tip);
  need(Array.isArray(copies)&&copies.length<=4&&posts instanceof Map,'parts');
  let nodes,accounts,pool;
  for(const item of copies){
    if(!tuple(item,2))continue;
    try {
      const contracts=accountsAt(root,item[0],item[1],binding);
      [nodes,accounts]=item;
      pool=contracts[2];
      break;
    } catch { /* Try an alternate holding under the very same root. */ }
  }
  need(pool,'missing storage at '+point);
  const count=pool(word(11n));
  need(count<=2048n,'publication bound');
  const entries=[];
  for(let i=0;i<Number(count);i++){
    const options=posts.get(i+1)??[];
    need(Array.isArray(options)&&options.length<=8,'publication copies');
    const found=options.find(entry=>{
      try { publication(entry,i,pool,accounts[2][0]);return true; }catch{return false;}
    });
    need(found,'missing publication '+(i+1));
    entries.push(found);
  }
  const raw=Buffer.from(JSON.stringify([SCHEMA,headers,nodes,accounts,entries])+'\n');
  need(raw.length<=8*1024*1024,'packet limit');
  return raw;
}
