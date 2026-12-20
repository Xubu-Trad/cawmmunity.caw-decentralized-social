// Synthetic arithmetic control. Weight changes are inputs and do not spend
// credit. Only earned, pending and consumed rewards are being compared.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Distribution} from '../logbook/rewards.mjs';

export function weights(){
  const pool=new Distribution();
  const people=Array.from({length:46},(_,i)=>({owner:i%13,stake:0n,realized:0n,liquid:0n}));
  const events=[],digest=createHash('sha256');
  let seed=7367,highest=0,moves=0,spends=0,paid=0n,sameOwner=0;
  const integer=n=>{seed=(seed*48271)%2147483647;return seed%n};
  function send(op,k,x){
    const n=BigInt(x),p=people[k];
    events.push([op,k,n.toString()]);
    if(op==='stake'){
      if(n>p.stake)pool.stake(p,n-p.stake);
      else{
        assert(n<p.stake);
        if(!n&&p.index!==pool.members.length-1)moves++;
        const back=p.stake-n;
        pool.unstake(p,back);
        p.liquid-=back;
      }
      highest=Math.max(highest,pool.members.length);
    }else if(op==='holder')p.owner=Number(n);
    else if(op==='spend'){pool.spend(p,n);spends++}
    else{
      const eligible=pool.members.filter(m=>m.owner!==p.owner);
      if(pool.members.length-eligible.length>1)sameOwner++;
      pool.reward(p,n,eligible.reduce((v,m)=>v+m.stake,0n));
      paid+=n;
    }
    let earned=0n;
    const out=people.map(a=>{
      const t=pool.pending(a);
      earned+=a.realized+t;
      return [a.liquid+t,a.realized+t,t,a.stake].map(String);
    });
    assert.equal(earned,paid);
    digest.update(JSON.stringify(out)+'\n');
  }
  for(let i=0;i<people.length;i++){
    send('stake',i,BigInt(i+1)*10n**19n+BigInt(integer(991)));
    if(i>1)send('reward',integer(i),integer(9)+1);
  }
  // Shrink across 32 and grow across it a second time.
  for(let n=0;n<24;n++){
    const i=people.indexOf(pool.members[integer(pool.members.length)]);
    send('stake',i,0);
    send('reward',integer(people.length),BigInt(integer(1000)+1)*10n**18n+1n);
  }
  for(const [i,a] of people.entries())if(!a.stake)send('stake',i,integer(792)+1);
  for(let round=0;round<480;round++){
    const k=integer(46),a=people[k],mode=integer(13);
    if(mode===0)send('holder',k,integer(13));
    else if(mode===1&&a.stake&&pool.members.length>15)send('stake',k,0);
    else if(mode===2){
      const next=BigInt(integer(1007)+1)*10n**16n;
      send('stake',k,next+(next===a.stake?1n:0n));
    }else if(mode===3&&a.liquid+pool.pending(a)>0n){
      send('spend',k,(a.liquid+pool.pending(a))/3n+1n);
    }else send('reward',k,round%3===0?1:BigInt(integer(30000)+1)*10n**18n+11n);
  }
  assert(highest>32&&moves>0&&spends>0&&sameOwner>0);
  return {events,vector:{steps:events.length,names:people.length,observations:people.length*events.length,
    sha256:digest.digest('hex')},highest,moves,spends,sameOwner};
}
