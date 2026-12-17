// Replay the trial's lazy reward distribution using event amounts and
// ownership at payment time. A transfer changes the holder, never the leaf.
// Keep all division remainders in integer units. Do not multiply by floats.
import {need} from '../state/trie.mjs';

export class Distribution {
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
