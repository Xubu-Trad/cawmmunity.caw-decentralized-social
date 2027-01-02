import test from 'node:test';
import assert from 'node:assert/strict';
import {stamp} from './collect.mjs';
import {inputs,continuity} from './prior-stop.mjs';

const pin=n=>n.toString(16).padStart(64,'0');
const hash=n=>'0x'+pin(n);
const slot=11880512,root=hash(1),t=stamp(slot),at=t+902;
const given={mode:'control',first:t+898,at,error:15,
  point:{root:hash(9),slot:slot-64,finalized:slot,hash:hash(2),stateRoot:hash(3),height:2000,at:t+900},
  tip:{root,slot,signatureSlot:slot+66,participants:487,hash:hash(2),stateRoot:hash(3),height:2000}};
const pair={slot,root,signature:slot+66,execution:2000,hash:hash(2),state:hash(3),
  seen:t+1022,closed:t+1056,paired:true,priorSlot:slot-32,priorRoot:hash(8),rotations:0};
const next={slot:slot+32,root:hash(4),signature:slot+99,execution:2032,hash:hash(5),state:hash(6),
  seen:t+1300,closed:t+1372,paired:true,priorSlot:slot,priorRoot:root,rotations:0};
const limit=stamp(next.slot)+1785;
const history={report:{scope:'HISTORICAL_ONLY',outside:'trace',network:11155111,
  initialTrustEstablished:false,independentCustody:false,publicTransactions:false,signingEnabled:false,
  uncertaintySeconds:15,path:[{},{}],finalized:next.slot,root:next.root,height:next.execution,
  hash:next.hash,stateRoot:next.state,expiresExclusive:limit,linkedPeriods:5},bindings:[pair,next]};
function run(a=given,h=history){return continuity(a,h,limit+1,limit+2,false)}

test('retain an earlier stop without treating a second copy as an additional signature',()=>{
  const result=run();
  assert.equal(result.priorAgeAtCapture,902);
  assert.equal(result.priorToArchiveSeconds,120);
  assert.equal(result.sameUpdateAtCommonStop,true);
  assert.equal(result.countsAsAdditionalConfirmation,false);
  assert.equal(result.terminalAgeAtCapture,988);
  assert.equal(result.fullPathRotations,5);
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.equal(result.checkedAt,null);
  for(const k of ['initialTrustEstablished','independentCustody','operatorIdentityVerified',
    'externalClockAuthenticated','signingEnabled','publicTransactions','release'])assert.equal(result[k],false);
  const other=structuredClone(history);other.bindings[0].signature++;
  assert.equal(run(given,other).countsAsAdditionalConfirmation,false);
});

test('even a real earlier state has to match the later paired path and precede the archive',()=>{
  for(const change of [
    {slot:slot-32},{root:hash(7)},{execution:1999},{hash:hash(8)},{state:hash(9)},
    {seen:at+30},{seen:at},{paired:false},{closed:null}
  ])assert.throws(()=>run(given,{...history,bindings:[{...pair,...change},next]}));
  assert.throws(()=>run(given,{report:{...history.report,path:[{}]},bindings:[pair]}));
  for(const change of [
    {slot:pair.slot},{priorSlot:slot+32},{priorRoot:hash(7)},{signature:pair.signature},
    {signature:slot+32},{root:pair.root},{seen:pair.closed+30},{paired:false},{closed:null},{rotations:1}
  ])assert.throws(()=>run(given,{...history,bindings:[pair,{...next,...change}]}));
  for(const change of [{root:hash(8)},{stateRoot:hash(9)},{hash:hash(1)},{height:19},
    {expiresExclusive:limit+1},{expiresExclusive:next.closed},{network:1},{uncertaintySeconds:1}]){
    assert.throws(()=>run(given,{...history,report:{...history.report,...change}}));
  }
});

test('stale earlier observations and completion at or after the cutoff fail closed',()=>{
  assert.throws(()=>run({...given,at:stamp(slot)+1785}));
  assert.throws(()=>run({...given,at:t+1}));
  for(const change of [{participants:341},{slot:slot+32},{signatureSlot:slot},{signatureSlot:slot+90}]){
    assert.throws(()=>run({...given,tip:{...given.tip,...change}}));
  }
  const client={...given,mode:'two-clients'};
  const proof={...history,report:{...history.report,outside:'standing-starts',scope:'TIMELY_COMPARISON_ONLY'}};
  const complete=end=>continuity(client,proof,limit-3,end,true);
  assert.equal(complete(limit-1).checkedAt,limit-1);
  assert.throws(()=>complete(limit));
  assert.throws(()=>complete(limit+1));
  assert.throws(()=>continuity(given,proof,limit-3,limit-1,true));
  assert.throws(()=>continuity(client,history,limit-3,limit-1,true));
});

test('an old control is a veto only, never a current two-operator comparison',()=>{
  const records=n=>Array.from({length:n},(_,i)=>['f'+i,pin(i+1)]).flat();
  const tail=['earlier','root',pin(60),'1797824934','saved',pin(61),'state',pin(62),'later',
    'old',pin(63),pin(64),'new',pin(65),pin(66),'until',String(next.slot),next.root];
  const earlier=['control','15',...records(5),'against','trace','15',...tail];
  const archived=inputs(['historical',...earlier]);
  assert.equal(archived.live,false);
  assert.throws(()=>inputs(['current',...earlier]));
  const outside=records(27).map((v,i)=>i%2?pin(100+i):'x'+v);
  const strict=['current','two-clients','15',...records(8),'against','standing-starts','15',
    ...outside,...tail];
  assert.equal(inputs(strict).live,true);
  for(const [a,b] of [[pin(8),pin(60)],[pin(8),pin(65)],['standing-starts','outside-starts'],
      ['two-clients','control'],['against','later']]){
    assert.throws(()=>inputs(strict.map(v=>v===a?b:v)));
  }
  assert.throws(()=>inputs(['historical',...earlier.slice(0,2),'bad',...earlier.slice(2)]));
});

test('a receipt cannot predate the signature anywhere in its declared clock range',()=>{
  const signed=stamp(given.tip.signatureSlot);
  const sample=(age,mode='control')=>({...given,mode,first:signed-8,
    point:{...given.point,at:signed-1},at:signed+age});
  const proof={...history,report:{...history.report,outside:'standing-starts',scope:'TIMELY_COMPARISON_ONLY'}};
  for(const age of [0,14]){
    assert.throws(()=>run(sample(age)),/prior observation/);
    assert.throws(()=>continuity(sample(age,'two-clients'),proof,limit-3,limit-1,true),/prior observation/);
  }
  assert.equal(run(sample(15)).priorSignature,given.tip.signatureSlot);
  assert.equal(continuity(sample(15,'two-clients'),proof,limit-3,limit-1,true).release,false);
});
