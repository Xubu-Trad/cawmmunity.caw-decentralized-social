// Account a complete authenticated receipt history for the pinned local
// FundedNames test. No tx senders, calls, signatures, browser, RPC or app DB.
import {data,hash,word,concat,need} from '../state/trie.mjs';
import {Distribution} from './rewards.mjs';

const tag=x=>hash(Buffer.from(x));
const transfer=tag('Transfer(address,address,uint256)');
const approval=tag('Approval(address,address,uint256)');
const applied=tag('Applied(uint256,uint256,uint8,uint256,bytes32,uint256)');
const publish=tag('Publish(bytes32,uint256,address,uint256,string)');
const paid=tag('Paid(uint256,uint256,bool)');
const reward=tag('PoolReward(uint256,uint256)');
const zero='0x'+'0'.repeat(40);
const ether=10n**18n;
const fees=[0n,0n,0n,0n,5000n,2000n,4000n,30000n].map(v=>v*ether);
const income=[0n,0n,0n,0n,0n,1600n,2000n,24000n].map(v=>v*ether);
const hex=v=>'0x'+v.toString(16).padStart(64,'0');
function address(topic){
  need(/^0x0{24}[a-f0-9]{40}$/.test(topic),'padded address');
  return '0x'+topic.slice(26);
}
function words(body,n){
  need(body.length===2+64*n,'log words');
  return Array.from({length:n},(_,i)=>BigInt('0x'+body.slice(2+64*i,2+64*(i+1))));
}

export class Ledger {
  names=new Map();owners=[];balances=new Map();publications=new Map();
  sequence=0;sent=0;failed=0;actions=0;moves=0;distribution=new Distribution();
  issued=0n;deposit=0n;withdraw=0n;extra=0n;direct=0n;allocated=0n;
  constructor(roles){
    [this.asset,this.registry,this.pool,this.wallet]=roles;
  }
  at(addr){return this.balances.get(addr)??0n}
  owner(id){
    const a=this.names.get(id);
    need(a,'unknown account');
    return a;
  }
  shift(id,old,next,n){
    need(next!==zero&&BigInt(id)>0n,'holder');
    if(old===zero){
      need(!this.names.has(id)&&this.names.size<4096,'new name');
      this.names.set(id,{id,owner:zero,epoch:0n,stake:0n,liquid:0n,direct:0n,realized:0n,
        posts:[],liked:new Set(),repeated:new Set(),following:new Set()});
    }
    const account=this.owner(id);
    need(account.owner===old,'prior holder');
    if(old!==next){
      account.owner=next;
      account.epoch++;
      this.owners.push({Block:n,ID:id,From:old,To:next});
    }
  }
  transfer(src,dst,v){
    need(dst!==zero&&v>0n,'token movement');
    if(src===zero){
      need(this.moves===0&&dst===this.asset&&v===2000000000000n*10000n*ether,'trial issuance');
      this.issued=v;
    }else{
      need(this.at(src)>=v,'insufficient holder amount');
      this.balances.set(src,this.at(src)-v);
    }
    this.balances.set(dst,this.at(dst)+v);
    this.moves++;
  }
  post(a,record,n){
    need(record.topics.length===4&&record.data.length>=194,'publication');
    const [,id,token,writer]=record.topics;
    const [epoch,offset,length]=words(record.data.slice(0,194),3);
    need(token===a.id&&epoch===a.epoch&&address(writer)===a.owner,'author at publication');
    need(offset===64n&&length>0n&&length<=8192n&&this.sequence<2048,'publication size');
    const bytes=data('0x'+record.data.slice(194),Math.ceil(Number(length)/32)*32);
    need(bytes.subarray(Number(length)).every(x=>x===0),'post padding');
    const text=bytes.subarray(0,Number(length));
    const body=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(text);
    const seq=++this.sequence;
    need(hash(concat(word(11155111n),word(BigInt(this.pool)),word(BigInt(seq)),
      data(token,32),word(epoch),data(hash(text),32)))===id&&!this.publications.has(id),'post ID');
    const post={ID:id,Block:n,Sequence:seq,Writer:a.owner,Epoch:String(epoch),Body:body};
    a.posts.push(post);
    this.publications.set(id,a.id);
  }
  apply(n,receipt){
    need(++this.sent<=4096,'history bound');
    if(!receipt.ok){
      need(n>4&&!receipt.logs.length,'failed receipt');
      this.failed++;
      return;
    }
    let action,posted,payment,allocation,entry,exit,social;
    for(const log of receipt.logs){
      const {address:src,topics:t,data:body}=log;
      if(src===this.registry&&t[0]===transfer){
        need(t.length===4&&body==='0x'&&!action,'NFT transfer');
        this.shift(t[3],address(t[1]),address(t[2]),n);
      }else if(src===this.asset&&t[0]===transfer){
        need(t.length===3,'token topics');
        const from=address(t[1]),to=address(t[2]),[value]=words(body,1);
        this.transfer(from,to,value);
        if(to===this.pool){need(!entry,'duplicate credit');entry={from,value}}
        if(from===this.pool){need(!exit,'duplicate debit');exit={to,value}}
      }else if(src===this.asset&&t[0]===approval){
        need(t.length===3&&body.length===66,'approval encoding');
      }else if(src===this.pool){
        need(!action,'unexpected action count or order');
        if(t[0]===applied){
          need(t.length===2,'action format');
          const [epoch,op,amount,target,targetEpoch]=words(body,5);
          const a=this.owner(t[1]);
          need(epoch===a.epoch&&op<=7n&&amount>0n,'action epoch');
          action={a,kind:Number(op),amount,target:hex(target),targetEpoch};
        }else if(t[0]===publish){
          need(!posted,'duplicate publication');posted=log;
        }else if(t[0]===paid){
          need(!payment&&t.length===2,'duplicate payment');
          const [value,staking]=words(body,2);
          need(staking===0n,'direct amount');
          payment={to:t[1],value};
        }else if(t[0]===reward){
          need(!allocation&&t.length===1,'duplicate reward');
          allocation=words(body,2);
        }else need(false,'unsupported pool event');
      }else need(false,'unsupported external event');
    }
    if(!action){
      need(!(exit||posted||payment||allocation),'unassigned event');
      this.extra+=entry?.value??0n;
    }else{
      const {kind:k,a,amount:v,target,targetEpoch:te}=action;
      need((k===0)===!!entry&&(k===1)===!!exit&&(k===4)===!!posted&&
        (k>4)===!!payment&&(k>=4)===!!allocation,'action effects');
      if(k<=4)need(BigInt(target)===0n&&te===0n,'unexpected target');
      if(k===0){
        need(entry.from===a.owner&&entry.value===v,'deposit');
        a.liquid+=v;
        this.deposit+=v;
      }else if(k===3)this.distribution.unstake(a,v);
      else{
        this.distribution.spend(a,v);
        if(k===1){
          need(exit.to===a.owner&&exit.value===v,'withdrawal');
          this.withdraw+=v;
        }else if(k===2)this.distribution.stake(a,v);
        else{
          need(v===fees[k],'trial amount');
          if(k===4)this.post(a,posted,n);
          else{
            const b=this.owner(k===7?target:this.publications.get(target));
            need(b.owner!==a.owner&&te===b.epoch&&payment.to===b.id&&payment.value===income[k],'payee epoch or amount');
            const actions=k===5?a.liked:k===6?a.repeated:a.following;
            need(!actions.has(target),'duplicate social action');
            actions.add(target);
            b.direct+=income[k];b.liquid+=income[k];this.direct+=income[k];
          }
          need(v-income[k]===allocation[0],'staking amount');
          this.distribution.reward(a,...allocation);
          this.allocated+=allocation[0];
          // These are the holders at this receipt, not transaction senders.
          // Return a result only after the accounting checks below.
          const recipient=payment?this.owner(payment.to):null;
          social={kind:['publish','like','recaw','follow'][k-4],
            actor:a.id,actorHolder:a.owner,actorEpoch:String(a.epoch),
            post:k===7?null:k===4?posted.topics[1]:target,
            recipient:recipient?.id??null,recipientHolder:recipient?.owner??null,
            recipientEpoch:recipient?String(recipient.epoch):null,
            charge:String(v),direct:String(income[k]),pool:String(allocation[0])};
        }
      }
      this.actions++;
    }
    need(this.withdraw<=this.deposit&&this.at(this.pool)===this.deposit-this.withdraw+this.extra,'custody');
    return social;
  }
  snapshot(){
    const records=new Map();
    let credit=0n,stake=0n,direct=0n,rewards=0n,active=0;
    for(const a of this.names.values()){
      const pending=this.distribution.pending(a);
      const value=a.liquid+pending;
      credit+=value;stake+=a.stake;direct+=a.direct;rewards+=a.realized+pending;
      if(a.stake)active++;
      records.set(a.id,{tokenId:a.id,owner:a.owner,Epoch:String(a.epoch),Credit:String(value),
        Stake:String(a.stake),Direct:String(a.direct),Rewards:String(a.realized+pending),
        Pending:String(pending),posts:a.posts.length?a.posts.slice():null});
    }
    need(this.issued>0n&&[...this.balances.values()].reduce((s,v)=>s+v,0n)===this.issued,'supply');
    need(credit+stake===this.deposit-this.withdraw&&this.at(this.pool)===credit+stake+this.extra,'liabilities');
    need(direct===this.direct&&rewards===this.allocated&&stake===this.distribution.total&&
      active===this.distribution.members.length,'earnings');
    return {records,transfers:this.owners.slice(),receipts:this.sent,reverted:this.failed,posts:this.sequence,
      applied:this.actions,moves:this.moves,active,pool:{totalCredit:String(credit),totalStaked:String(stake),
        escrow:String(this.at(this.pool))},walletTokens:String(this.at(this.wallet)),deposited:String(this.deposit),
      withdrawn:String(this.withdraw),surplus:String(this.extra),issued:String(this.issued),holders:new Map(this.balances)};
  }
}
