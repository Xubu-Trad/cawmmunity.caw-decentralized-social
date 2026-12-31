// Run with Node 24 using only built-in modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {lanternRules} from './rules.mjs';
const {face,suit,evaluate,shuffle,deal,view,act,legal}=lanternRules();
const id=v=>'23456789TJQKA'.indexOf(v[0])+13*'cdhs'.indexOf(v[1]);
const pack=()=>Array.from({length:52},(_,i)=>i);
const cards=s=>s.split(' ').map(id);
const score=s=>evaluate(cards(s)).score;
test('all hand classes, the low ace, competing full houses and kickers',()=>{
  const sorted=[
    '2s 3s 5h 6d 9h','Ac Ah 3d 5d Ts','As Ks Ad Kh 2c',
    'As Ac Ah 3h 2d','2c 3d 4s 5c Ad','2c 3c Kc 5c Ac',
    '3s 3c 3h 7d 7s','2c 2d 2h 2s Ad','As 2s 3s 4s 5s','Ts Js Qs Ks As'];
  assert.deepEqual(sorted.map(s=>score(s)),sorted.map(s=>score(s)).sort((a,b)=>a-b));
  assert.deepEqual(sorted.map(s=>evaluate(cards(s)).rank),
    ['high','pair','two','three','straight','flush','full','four','straightFlush','straightFlush']);
  assert.ok(score('2s 3c 4h 5s 6s')>score('As 2h 3c 4s 5h'));
  assert.ok(score('As Ac Ah Js Jd Jh 7d')===score('As Ac Ah Jd Jh'));
  assert.ok(score('2d 2c 3d 3s Ah')>score('3d 3c 2h 2s Kh'));
  assert.ok(score('Qc Qd As 5d 6h')>score('Qh Qs Ks Jd Tc'));
  assert.ok(score('As Ah Qs Qc Qd 2h 3s')>score('2c 2d 2h Ks Kd Qs 3c'));
  assert.throws(()=>evaluate(cards('2d 2d 3d 3c 7s')));
  assert.throws(()=>evaluate([0,1,2,3,52]));
});
test('all 52 cards are unique, and only the seat holder sees their cards',()=>{
  const random=shuffle();
  assert.deepEqual(random.sort((a,b)=>a-b),pack());
  assert.equal(face(12),14);assert.equal(suit(13),1);
  const game=deal(null,pack(),0);
  assert.deepEqual(game.stack,[990,980]);
  assert.deepEqual(view(game,0).cards,[[1,3],null]);
  assert.deepEqual(view(game,1).cards,[null,[0,2]]);
  assert.deepEqual(view(game,1).board,[]);
  assert.throws(()=>deal(null,Array(52).fill(1),0));
  assert.throws(()=>view(game,2));
  assert.throws(()=>act(game,1,'call'));
  assert.throws(()=>act(game,0,'check'));
  assert.throws(()=>act(game,0,'raise',39));
  assert.throws(()=>act(game,0,'raise',1001));
  assert.throws(()=>act(game,0,'raise',44.5));
  assert.throws(()=>act(game,0,'call',20));
  assert.throws(()=>act(game,0,'all-in'));
});
test('blinds, minimum re-raise, last aggressor, check-back, dealer change and folding',()=>{
  const g=deal(null,pack(),0);
  assert.equal(legal(g,0).call,10);
  act(g,0,'call');assert.equal(g.street,0);assert.equal(g.turn,1);
  act(g,1,'raise',80);assert.equal(legal(g,0).min,140);
  assert.throws(()=>act(g,0,'raise',139));
  act(g,0,'call');assert.equal(g.street,1);assert.equal(g.turn,1);
  assert.deepEqual(view(g,0).board,[5,6,7]);
  act(g,1,'check');act(g,0,'raise',60);act(g,1,'raise',120);
  act(g,0,'fold');assert.deepEqual(g.stack,[860,1140]);
  assert.equal(view(g,1).cards[0],null);assert.equal(view(g,0).cards[1],null);
  assert.equal(view(g,0).board.length,3);
  assert.throws(()=>act(g,0,'fold'));
  const h=deal(g,pack());assert.equal(h.dealer,1);assert.equal(h.hand,2);
  assert.equal(h.turn,1);
});
test('play the board, split the pot and deal no extra betting rounds after an all-in',()=>{
  const order=pack();
  for(const [i,c] of [[5,8],[6,9],[7,10],[9,11],[11,12]]){
    const j=order.indexOf(c);[order[i],order[j]]=[order[j],order[i]];
  }
  const g=deal(null,order,0);
  act(g,0,'raise',1000);
  assert.deepEqual(legal(g,1),{call:980,to:1000,min:1000,max:1000,raise:false});
  act(g,1,'call');assert.equal(g.turn,null);
  assert.deepEqual(g.result.ranks,['straightFlush','straightFlush']);
  assert.deepEqual(g.result.paid,[1000,1000]);
  assert.deepEqual(g.stack,[1000,1000]);
  assert.equal(g.result.winner,null);
  assert.ok(view(g,0).cards[1]);
});
test('effective cap and short blinds conserve chips without requiring side pots',()=>{
  const prev=(a,b)=>({dealer:0,result:true,stack:[a,b],hand:2});
  for(const amount of [1,5,10,11,15,19,20,21,39,100]){
    for(const row of [[amount,2000-amount],[2000-amount,amount]]){
      const g=deal(prev(...row),pack());
      if(amount<=10)assert.ok(g.result);
      else{
        const a=legal(g,1);assert.equal(a.max,amount);
        if(a.raise){act(g,1,'raise',a.max);act(g,0,'call')}else act(g,1,'call');
      }
      assert.equal(g.result.pot,amount*2);
      assert.equal(g.stack[0]+g.stack[1],2000);
    }
  }
});
test('seeded actions across 600 disposable hands keep the board, turn and stacks consistent',()=>{
  let seed=712,visits=new Set();
  const next=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  let g=null;
  for(let round=0;round<600;round++){
    const x=pack();
    for(let i=51;i>0;i--){const j=next(i+1);[x[i],x[j]]=[x[j],x[i]]}
    g=deal(g&&!g.stack.includes(0)?g:null,x,g&&!g.stack.includes(0)?1-g.dealer:next(2));
    for(let k=0;!g.result;k++){
      assert.ok(k<120);
      const v=view(g,g.turn);visits.add(v.street);
      assert.equal(v.cards[1-g.turn],null);
      assert.equal(v.stack[0]+v.stack[1]+v.pot,2000);
      const a=v.legal;
      if(a.raise&&next(4)===1)act(g,g.turn,'raise',a.min+next(a.max-a.min+1));
      else act(g,g.turn,a.call?next(6)===1?'fold':'call':'check');
    }
    assert.equal(g.stack[0]+g.stack[1],2000);
    assert.equal(g.result.pot,g.result.paid[0]+g.result.paid[1]);
    if(g.result.why==='show')assert.equal(view(g,0).board.length,5);
  }
  assert.equal(visits.size,4);
});
