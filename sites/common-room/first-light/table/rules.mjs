// The Lantern Table. Two equal stacks of play chips, no accounts or transfers.
// Common rules for a trusted server deal and a separate local practice game.
export function lanternRules(){
  const stack=1000,small=10,big=20;
  const streets=['preflop','flop','turn','river'];
  const show=[0,3,4,5];
  const hands=['high','pair','two','three','straight','flush','full','four','straightFlush'];
  const valid=(ok)=>{if(!ok)throw Error('Invalid table action')};
  const sum=a=>a[0]+a[1];
  const max=a=>Math.max(...a);
  // Rejection sampling avoids a modulo bias. Only the dealer calls this.
  function random(n){
    valid(Number.isSafeInteger(n)&&n>0&&n<=65536);
    const b=new Uint16Array(1),limit=65536-65536%n;
    do{crypto.getRandomValues(b)}while(b[0]>=limit);
    return b[0]%n;
  }
  function shuffle(){
    const cards=Array.from({length:52},(_,i)=>i);
    for(let i=51;i>0;i--){
      const j=random(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];
    }
    return cards;
  }
  const face=c=>c%13+2,suit=c=>Math.floor(c/13);
  function five(cards){
    const ranks=cards.map(face).sort((a,b)=>b-a);
    const counts=new Map();
    for(const r of ranks)counts.set(r,(counts.get(r)||0)+1);
    const groups=Array.from(counts).sort(([a,n],[b,m])=>m-n||b-a);
    const flush=cards.every(c=>suit(c)===suit(cards[0]));
    const high=counts.size!==5?0:ranks[0]-ranks[4]===4?ranks[0]:
      ranks[0]===14&&ranks[1]===5?5:0;
    const n=groups[0][1],other=groups[1]?.[1];
    const rank=flush&&high?8:n===4?7:n===3&&other===2?6:flush?5:high?4:
      n===3?3:n===2&&other===2?2:n===2?1:0;
    const digits=high?[high]:groups.map(([r])=>r);
    let score=rank;
    for(let i=0;i<5;i++)score=score*15+(digits[i]||0);
    return score;
  }
  function evaluate(cards){
    valid(Array.isArray(cards)&&cards.length>=5&&cards.length<=7&&new Set(cards).size===cards.length&&
      cards.every(n=>Number.isInteger(n)&&n>=0&&n<52));
    let best=-1;
    for(let a=0;a<cards.length-4;a++)
      for(let b=a+1;b<cards.length-3;b++)
        for(let c=b+1;c<cards.length-2;c++)
          for(let d=c+1;d<cards.length-1;d++)
            for(let e=d+1;e<cards.length;e++)
              best=Math.max(best,five([cards[a],cards[b],cards[c],cards[d],cards[e]]));
    return {score:best,rank:hands[Math.floor(best/15**5)]};
  }
  function audit(g){
    valid(g.stack.every(v=>Number.isSafeInteger(v)&&v>=0)&&g.spent.every(v=>Number.isSafeInteger(v)&&v>=0)&&
      sum(g.stack)+sum(g.spent)===2*stack&&g.bet.every((v,i)=>v>=0&&v<=g.spent[i])&&
      g.stack.length===2&&g.bet.length===2&&g.spent.length===2&&
      (g.result?g.turn===null&&sum(g.spent)===0:[0,1].includes(g.turn)&&g.stack[g.turn]>0));
  }
  function pay(g,i,to){
    const amount=to-g.bet[i];
    valid(Number.isSafeInteger(amount)&&amount>=0&&amount<=g.stack[i]);
    g.stack[i]-=amount;g.bet[i]=to;g.spent[i]+=amount;
  }
  function finish(g,folded=null){
    const pot=sum(g.spent),paid=[0,0],why=folded===null?'show':'fold';
    let ranks=null,winner;
    if(why==='show'){
      valid(g.spent[0]===g.spent[1]);
      g.street=3;
      const scores=g.hole.map(pair=>evaluate([...pair,...g.community]));
      ranks=scores.map(s=>s.rank);
      winner=scores[0].score===scores[1].score?null:(scores[0].score>scores[1].score?0:1);
    }else winner=1-folded;
    if(winner===null){paid[0]=paid[1]=pot/2}else paid[winner]=pot;
    g.stack=g.stack.map((v,i)=>v+paid[i]);
    g.result={why,winner,pot,paid,ranks};g.turn=null;g.spent=[0,0];g.bet=[0,0];
  }
  function deal(previous=null,pack=shuffle(),dealer=previous?1-previous.dealer:random(2)){
    valid(dealer===0||dealer===1);
    valid(pack.length===52&&new Set(pack).size===52&&pack.every(c=>Number.isInteger(c)&&c>=0&&c<52));
    if(previous)valid(previous.result&&previous.stack.every(n=>n>0)&&dealer!==previous.dealer);
    const hole=[[],[]];
    for(let i=0;i<4;i++)hole[(1-dealer+i)%2].push(pack[i]);
    // Only save cards needed for this hand. Indices 4, 8 and 10 are burns.
    const g={dealer,hand:(previous?.hand||0)+1,hole,community:[pack[5],pack[6],pack[7],pack[9],pack[11]],
      stack:previous?[...previous.stack]:[stack,stack],bet:[0,0],spent:[0,0],street:0,seen:[false,false],
      turn:dealer,increment:big,result:null,last:null};
    const ceiling=Math.min(...g.stack);
    pay(g,dealer,Math.min(small,ceiling));pay(g,1-dealer,Math.min(big,ceiling));
    if(g.bet[0]===g.bet[1]&&g.stack.includes(0))finish(g);
    audit(g);return g;
  }
  function legal(g,i){
    if(g.result||g.turn!==i)return null;
    const high=max(g.bet),call=high-g.bet[i];
    // Two seats. Never collect an amount the other seat cannot match.
    const cap=Math.min(...g.bet.map((v,s)=>v+g.stack[s]));
    return {call,to:high,min:Math.min(high+g.increment,cap),max:cap,raise:cap>high};
  }
  function act(g,i,type,to){
    valid((i===0||i===1)&&!g.result&&g.turn===i);
    const a=legal(g,i),v=1-i;
    valid(type==='raise'||to===undefined);
    if(type==='fold'){
      valid(a.call>0);finish(g,i);
    }else{
      if(type==='raise'){
        valid(a.raise&&Number.isSafeInteger(to)&&to>=a.min&&to<=a.max);
        pay(g,i,to);g.increment=Math.max(g.increment,to-a.to);
        g.seen[v]=false;
      }else{
        valid(type===(a.call?'call':'check'));
        pay(g,i,a.to);
      }
      g.seen[i]=true;
      if(g.bet[0]===g.bet[1]&&(g.seen.every(Boolean)||g.stack.includes(0))){
        if(g.street===3||g.stack.includes(0))finish(g);
        else{
          g.street++;g.turn=1-g.dealer;g.bet=[0,0];g.seen=[false,false];g.increment=big;
        }
      }else g.turn=v;
    }
    g.last={seat:i,type,amount:type==='raise'?to:type==='call'?a.call:0};
    audit(g);return g;
  }
  function view(g,i){
    valid(i===0||i===1);audit(g);
    const revealed=g.result?.why==='show';
    const {dealer,hand,stack,bet,turn,last,result}=g;
    // Construct an allow-list. Never serialize an unrevealed board or folded hand.
    return {seat:i,dealer,hand,stack:[...stack],bet:[...bet],turn,street:streets[g.street],
      board:g.community.slice(0,show[g.street]),cards:g.hole.map((pair,k)=>k===i||revealed?[...pair]:null),
      pot:result?result.pot:sum(g.spent),last:last?{...last}:null,
      result:result?{...result,paid:[...result.paid],ranks:revealed?[...result.ranks]:null}:null,
      legal:legal(g,i),ended:!!result&&g.stack.includes(0)};
  }
  return {stack,small,big,random,shuffle,face,suit,evaluate,deal,act,view,legal};
}
