// Run only the exact local release invitation logic. No host, browser or network.
// Do not accept substitute script bytes or use this harness for visitor content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';

const dir=process.env.PAIR;
assert(dir);
const body=readFileSync(join(dir,'cawmmunity.tech/public/i-social.js'),'utf8');
const paired=JSON.parse(readFileSync(join(dir,'release.json'),'utf8'));
assert(['Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light'].includes(paired.edition));
assert.equal(createHash('sha256').update(body).digest('hex'),
  paired.edition==='Reading 16.3 · In Clear Light'?
  'ecd156b1d9deac076584cdfbd1375c2c5ca9e7a72c71cc09ca211d0b8a31fca5':
  '0b890ad7a88107221f7ac2404d3a4ec9ecd244f949e903c93336b110a962d50e');
assert.equal(body,readFileSync(join(dir,'cawmmunity.codes/public/i-social.js'),'utf8'));
const ttl=300000, origin=1797300000000;
const id='3b4c32ec-183a-43d4-9bed-e14b09578695';
const start=body.indexOf('  function arrival() {');
const end=body.indexOf('  function dismiss() {',start);
assert(start>0 && end>start && body.includes('const maxReturnAge=5*60*1000;'));
const subset=new Script(`(()=>{
  let localEnd;
  const intentKey='test';
  const maxReturnAge=5*60*1000;
  ${body.slice(start,end)}
  return {remaining:timeLeft,stamp:readTime};
})()`);
function visit({wall=0,browser=wall,at=origin,legacy=false,same=true,
    query='journal-entry='+id,historyType='navigate',consumable=true,current='',saved='',
    raw=JSON.stringify({at,marker:same?id:'another',end:saved,...legacy?{}:{window:1}})}={}) {
  const ref={href:'https://example.invalid/?theme=xubu&'+query+'#journal/profile'};
  const state={wall:origin+wall,browser:origin+browser,tick:1000,token:raw,current};
  const {remaining,stamp}=subset.runInNewContext({
    URL,location:ref,lastEnd:()=>state.current,
    history:{state:null,replaceState:(_,title,href)=>{ref.href=new URL(href,ref.href).href;}},
    cache:(key,val)=>{
      if(key!=='test')return true;
      if(val===undefined)return state.token;
      if(val!==null||!consumable)return false;
      state.token=null;
      return true;
    },
    Date:{now:()=>state.wall},
    performance:{get timeOrigin(){return state.browser-1000;},now:()=>state.tick,
      getEntriesByType:()=>[{type:historyType}]}
  },{contextCodeGeneration:{strings:false,wasm:false}});
  assert.equal(ref.href,'https://example.invalid/?theme=xubu#journal/profile');
  if(consumable)assert.equal(state.token,null);
  return {state,remaining,stamp};
}

test('both observed return corrections still consume their full measured ages',()=>{
  assert.equal(visit({wall:-1763,browser:716}).remaining(),ttl-716);
  assert.equal(visit({wall:559,browser:-1919}).remaining(),ttl-559);
  const v=visit({wall:500});
  v.state.wall=origin-1362;
  v.state.tick+=867;
  assert.equal(v.remaining(),ttl-1367);
});

test('earliest departure and latest return bound both elapsed times',()=>{
  let cases=0;
  for(const skew of [-2478,0,2478]){
    const departed=visit({wall:0,browser:skew}).stamp(true);
    assert.equal(departed,origin+Math.min(skew,0));
    for(const wall of [-1000,0,430,ttl-1,ttl,ttl+1]){
      for(const browser of [-1800,0,716,ttl-1,ttl,ttl+1]){
        const r=visit({at:departed,wall,browser});
        const age=origin+Math.max(wall,browser)-departed;
        const expected=age<0 || Math.abs(wall-browser)>=ttl ? 0 : Math.max(0,ttl-age);
        const left=r.remaining();
        assert.equal(left,expected);
        if(left>0){
          assert(left<=ttl-wall && left<=ttl-(browser-skew));
          r.state.tick+=left;
          assert.equal(r.remaining(),0);
        }
        cases++;
      }
    }
  }
  assert.equal(cases,108);
});

test('one use, one tab, original sign-out marker and a valid timestamp are mandatory',()=>{
  for(const options of [
    {query:'journal-entry='+id+'&journal-entry='+id},{query:'journal-entry=bad'},{same:false},
    {raw:null},{raw:'broken'},{raw:'null'},{at:'1797300000000'},{at:null},{at:origin+1},
    {at:origin-ttl},{wall:-1,browser:-1},{wall:1,browser:-ttl},{wall:NaN},{browser:NaN},
    {historyType:'back_forward'},{current:'left'},{saved:'left'},{consumable:false},
    {legacy:true,wall:-1,browser:100}
  ])assert.equal(visit(options).remaining(),0);
  assert.equal(visit({legacy:true,wall:50,browser:50}).remaining(),ttl-50);
});

test('expiry, invalid time and a change of account cancel an open choice',()=>{
  for(const change of [{wall:origin+ttl},{tick:ttl+1000},{tick:999},{tick:Infinity},
       {wall:NaN},{browser:NaN},{wall:origin-ttl},{current:'signed out'}]){
    const {state,remaining}=visit();
    assert.equal(remaining(),ttl);
    Object.assign(state,change);
    assert.equal(remaining(),0);
  }
});
