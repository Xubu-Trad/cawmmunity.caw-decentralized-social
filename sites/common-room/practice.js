// Disposable browser rehearsal. No provider, network, address, key or privileged account.
// The only inputs are practice actions. Never consume a balance from an export.
((root)=>{
'use strict';
const need=(ok,why='invalid')=>{if(!ok)throw Error(why)};
const format='caw.practice.actions/1';
const unit=10n**18n, grant=2000000000000n*unit;
const tiers=[1000000000000n,240000000000n,60000000000n,6000000000n,200000000n,20000000n,10000000n,1000000n];
const wallets=Object.freeze(['A','B','C']);
const fees=Object.freeze({publish:[5000n,0n],like:[2000n,1600n],recaw:[4000n,2000n],follow:[30000n,24000n]});
const cap=360, maxBytes=900000;
function validText(t){
  if(typeof t!=='string'||!t.trim()||t.length>840||Array.from(t).length>420)return false;
  return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ud800-\udfff]/u.test(t);
}
function quote(n){
  // The 64-byte ceiling is a local reader limit. No destination is assigned.
  need(typeof n==='string'&&n.length>=1&&n.length<=64&&!/[^a-z0-9]/.test(n),'name');
  return tiers[Math.min(n.length,8)-1]*unit;
}
function cost(kind,n){
  if(kind==='register')return {total:quote(n),pool:0n,direct:0n};
  if(Object.hasOwn(fees,kind)){
    const [total,direct]=fees[kind];
    return {total:total*unit,pool:(total-direct)*unit,direct:direct*unit};
  }
  need(['stake','unstake','deposit','withdraw','transfer'].includes(kind));
  return {total:0n,pool:0n,direct:0n};
}
// Same integer accounting and carry as the independent receipt reader.
// See release/sepolia/replay/block-range/logbook/rewards.mjs.
class Distribution {
  members=[];
  levels=[new Map()];
  get height(){return this.levels.length-1}
  get total(){return this.at(this.height,0).weight}
  at(level,index){
    const row=this.levels[level];
    if(!row.has(index))row.set(index,{weight:0n,amount:0n,carry:0n});
    return row.get(index);
  }
  split(node,amount,left){
    need(node.weight>0n&&node.carry>=0n&&node.carry<node.weight&&left<=node.weight,'reward denominator');
    const scaled=amount*left+node.carry;
    return [scaled/node.weight,scaled%node.weight];
  }
  settle(i) {
    for(let h=this.height;h>0;h--){
      const j=i>>h,p=this.at(h,j);
      if(!p.amount)continue;
      const left=this.at(h-1,2*j),right=this.at(h-1,2*j+1);
      const [share,remainder]=this.split(p,p.amount,left.weight);
      left.amount+=share;right.amount+=p.amount-share;
      p.carry=remainder;p.amount=0n;
    }
    const leaf=this.at(0,i);
    if(leaf.amount){
      const a=this.members[i];
      need(a!==undefined,'unassigned payout');
      a.liquid+=leaf.amount;a.realized+=leaf.amount;
      leaf.amount=0n;
    }
  }
  change(i,weight){
    this.settle(i);
    const prior=this.at(0,i).weight;
    for(let h=0;h<=this.height;++h){
      const node=this.at(h,i>>h);
      node.weight+=weight-prior;
      need(node.weight>=0n&&node.weight<(1n<<128n),'weight');
      node.carry=0n;
    }
  }
  spend(a,value){
    if(a.stake)this.settle(a.index);
    need(value>0n&&a.liquid>=value,'available credit');
    a.liquid-=value;
  }
  stake(a,value){
    need(value>0n,'stake');
    if(!a.stake){
      const i=this.members.length;
      need(i<4096,'member limit');
      if(i===2**this.height){
        const prior=this.total;
        this.levels.push(new Map());
        this.at(this.height,0).weight=prior;
      }
      a.index=i;
      this.members.push(a);
    }
    a.stake+=value;
    this.change(a.index,a.stake);
  }
  unstake(a,value){
    need(value>0n&&a.stake>=value,'unstake');
    a.stake-=value;
    const i=a.index;
    this.change(i,a.stake);
    if(!a.stake){
      const j=this.members.length-1;
      if(i!==j){
        const moved=this.members[j];
        this.change(j,0n);
        this.members[i]=moved;
        moved.index=i;
        this.change(i,moved.stake);
      }
      this.members.pop();
      delete a.index;
    }
    a.liquid+=value;
  }
  reward(payer,value,eligible){
    const prior=this.total;
    const excluded=this.members.filter(a=>a.owner===payer.owner);
    for(const a of excluded)this.change(a.index,0n);
    need(eligible===this.total&&eligible>0n&&value>0n,'eligible stake');
    this.at(this.height,0).amount+=value;
    for(const a of excluded)this.change(a.index,a.stake);
    need(this.total===prior,'restored weight');
  }
  pending(a){
    if(!a.stake)return 0n;
    const i=a.index;
    need(this.members[i]===a&&this.at(0,i).weight===a.stake,'stake leaf');
    let value=0n;
    for(let h=this.height;h>0;--h){
      const k=i>>(h-1),parent=this.at(h,k>>1);
      value+=parent.amount;
      const [share]=this.split(parent,value,this.at(h-1,k&~1).weight);
      value=(k&1)?value-share:share;
    }
    return value+this.at(0,i).amount;
  }
}

function replay(actions){
  need(Array.isArray(actions)&&actions.length<=cap,'limit');
  const cash=new Map(wallets.map(key=>[key,grant]));
  const people=new Map(),posts=[],journal=[],seen=new Set();
  const dist=new Distribution();
  let quotes=0n,vault=0n,settled=0n,allocated=0n;
  for(const row of actions){
    need(Array.isArray(row)&&row.length===5);
    const [kind,actor,name,epoch,input]=row;
    need(typeof kind==='string'&&cash.has(actor)&&Number.isSafeInteger(epoch));
    const {total,direct,pool}=cost(kind,name);
    let who=people.get(name),recipient=null,delta=0n;
    const prior=cash.get(actor);
    if(kind==='register'){
      need(input===null&&epoch===0&&!who&&people.size<64,'name');
      need(prior>=total,'insufficient');
      cash.set(actor,prior-total);
      quotes+=total;
      who={name,owner:actor,epoch:1,stake:0n,liquid:0n,direct:0n,realized:0n};
      people.set(name,who);
    }else{
      need(who&&who.owner===actor&&who.epoch===epoch,'owner');
      if(kind==='transfer'){
        need(cash.has(input)&&actor!==input,'owner');
        who.owner=input;
        who.epoch++;
      }else if(total===0n){
        need(typeof input==='string'&&input.length<=36&&/^[1-9][0-9]*$/.test(input),'amount');
        delta=BigInt(input);
        if(kind==='deposit'){
          need(prior>=delta,'insufficient');
          who.liquid+=delta;
          vault+=delta;
          cash.set(actor,prior-delta);
        }else if(kind==='unstake'){
          need(who.stake>=delta,'insufficient');
          dist.unstake(who,delta);
        }else{
          need(who.liquid+dist.pending(who)>=delta,'insufficient');
          dist.spend(who,delta);
          if(kind==='stake')dist.stake(who,delta);
          else{
            need(kind==='withdraw'&&vault>=delta);
            vault-=delta;
            cash.set(actor,prior+delta);
          }
        }
      }else{
        need(who.liquid+dist.pending(who)>=total,'insufficient');
        const eligible=dist.members.reduce((sum,p)=>p.owner===actor?sum:sum+p.stake,0n);
        need(eligible>0n,'stake');
        if(kind==='publish'){
          need(validText(input),'text');
          posts.push({id:posts.length+1,name,writer:actor,epoch,body:input});
        }else{
          // A target is pinned to its current ownership epoch. The original
          // writer of a post stays separately recorded through every transfer.
          need(Array.isArray(input)&&input.length===2);
          const [target,when]=input;
          if(kind==='follow')recipient=people.get(target);
          else{
            need(Number.isSafeInteger(target)&&target>=1&&target<=posts.length);
            recipient=people.get(posts[target-1].name);
          }
          need(recipient&&recipient.epoch===when&&recipient.owner!==actor,'owner');
          const id=[kind,name,target].join('/');
          need(!seen.has(id),'duplicate');
          seen.add(id);
        }
        dist.spend(who,total);
        if(recipient){recipient.liquid+=direct;recipient.direct+=direct;}
        dist.reward(who,pool,eligible);
        settled+=direct;
        allocated+=pool;
      }
    }
    journal.push({pos:journal.length+1,kind,actor,name,epoch,amount:delta,total,direct,pool,
      recipient:recipient?.name??null,owner:who.owner,wallet:cash.get(actor),credit:who.liquid+dist.pending(who)});
    need([...cash.values()].reduce((s,v)=>s+v,0n)+quotes+vault===grant*3n,'supply');
  }
  const accounts=[...people.values()].map(a=>{
    const pending=dist.pending(a);
    return {name:a.name,owner:a.owner,epoch:a.epoch,stake:a.stake,credit:a.liquid+pending,
      direct:a.direct,rewards:a.realized+pending,pending};
  });
  need(accounts.reduce((s,a)=>s+a.direct,0n)===settled,'direct');
  need(accounts.reduce((s,a)=>s+a.rewards,0n)===allocated,'allocation');
  need(accounts.reduce((s,a)=>s+a.credit+a.stake,0n)===vault,'vault');
  return {balances:Object.fromEntries(cash),accounts,posts,journal,vault,quotes,
    realFunds:false,signing:false,network:null,burnDestination:null,verified:false};
}
const bytes=text=>new TextEncoder().encode(text).length;
function encode(actions){
  replay(actions);
  const text=JSON.stringify([format,actions]);
  need(bytes(text)<=maxBytes,'limit');
  return text;
}
function decode(text){
  need(typeof text==='string'&&text.length<=maxBytes&&bytes(text)<=maxBytes);
  const packageData=JSON.parse(text);
  need(Array.isArray(packageData)&&packageData.length===2&&packageData[0]===format);
  // Reject noncanonical, malformed or extra material before display.
  need(encode(packageData[1])===text);
  return packageData[1];
}
const u=n=>String(BigInt(n)*unit);
function start(){
  // Two fictional neighbours make social practice possible immediately.
  return [['B','rookhand'],['C','veilwing']].flatMap(([id,name],i)=>[
    ['register',id,name,0,null],['deposit',id,name,1,u(80000)],
    ['stake',id,name,1,u(100)],...(i?[['publish',id,name,1,'☾   ✦   #CAW']]:[])
  ]);
}
const api=Object.freeze({replay,quote,cost,validText,encode,decode,unit,maxBytes,cap,wallets,start});
if(typeof module==='object'&&module.exports)module.exports=api;
else Object.defineProperty(root,'CAWPractice',{value:api});
})(globalThis);
