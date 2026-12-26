// C-004 / row 09. Read-only alternatives. No publishing or policy switch.
import {createHash} from 'node:crypto';
import {keccak256Hex} from '../../reference/keccak256.mjs';

const graphemes=new Intl.Segmenter('en',{granularity:'grapheme'});
const within=n=>n>=1&&n<=420;
const sha=b=>createHash('sha256').update(b).digest('hex');
const check=(v,m)=>{if(!v)throw new Error(m)};
const limit=8192; // review resource bound, not a message limit
const hex=b=>Buffer.from(b).toString('hex');

function strict(value){
  check(typeof value==='string'&&value.length<=limit&&value.isWellFormed(),'malformed or oversized UTF-16');
  const data=Buffer.from(value,'utf8');
  check(data.length<=limit,'review input too large');
  return data;
}
export function decode(bytes){
  check(bytes instanceof Uint8Array&&bytes.length<=limit,'review input');
  // Initial U+FEFF is part of the authorized message, not a file signature.
  const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  check(strict(s).equals(bytes),'round trip');
  return s;
}
export function measure(value){
  const data=strict(value);
  const bytes=data.length,scalars=Array.from(value).length,units=value.length;
  let clusters=0;
  for(const _ of graphemes.segment(value))clusters++;
  return {bytes,units,scalars,clusters,sha256:sha(data),
    provisional:within(scalars)&&bytes<=1680,
    utf8Alternative:within(bytes),utf16Alternative:within(units),
    clusterAlternative:within(clusters),boundedClusters:within(clusters)&&bytes<=1680,
    nfcWouldChange:value!==value.normalize('NFC'),
    containsControls:/[\p{Cc}\p{Cf}]/u.test(value),blankAfterTrim:!value.trim()};
}

// Compare the exact composition with the exact recovered bytes. An invalid
// sequence must not be repaired, trimmed, shortened or replaced with U+FFFD.
export function compareText(composed,stored){
  const wanted=strict(composed);
  const recovered=decode(stored);
  const same=wanted.equals(stored);
  const before=measure(composed),after=measure(recovered);
  return {before,after,same,repeatReview:!same,
    normalizedEqual:composed.normalize('NFC')===recovered.normalize('NFC'),
    finality:false,authorized:false};
}

// Construct boundary strings with precisely n scalar values. No font or
// translation service participates in the decision. Never dereference a URL.
export function examples(){
  const rows=[];
  const row=(name,text)=>rows.push({name,text});
  const seq=(whole,n)=>{
    const count=Array.from(whole).length;
    return whole.repeat(Math.floor(n/count))+'a'.repeat(n%count);
  };
  for(const n of [419,420,421]){
    for(const [name,unit] of Object.entries({
      ascii:'a',accent:'é',combining:'e\u0301',japanese:'烏',persian:'ک',
      arabic:'ع',supplementary:'🌙',flag:'🇯🇵',family:'👩‍👩‍👧‍👦',crlf:'\r\n'
    }))row(name+'-'+n,seq(unit,n));
    row('url-'+n,'https://example.invalid/'.padEnd(n,'z'));
  }
  row('literal-overlong-cluster','e'+'\u0301'.repeat(1000));
  row('no-break-join','👩‍🔬'.repeat(420));
  row('uncomposed-420-pairs','e\u0301'.repeat(420));
  row('regional-pairs','🇯🇵'.repeat(420));
  row('blank',' ');
  row('nul','a\0b');
  row('initial-mark','\ufefftext');
  row('directional-isolates','\u2067مرحبا\u2069');
  row('empty','');
  return rows;
}

export function compareCounts(){
  const samples=examples();
  const rows=samples.map(({name,text})=>{
    const original=strict(text);
    const pair=compareText(text,original);
    check(pair.same,'example changed');
    return {name,...pair.before};
  });
  const disagreements={};
  for(const key of ['utf8Alternative','utf16Alternative','clusterAlternative','boundedClusters']){
    const over=rows.filter(x=>x.provisional&&!x[key]).map(x=>x.name);
    const under=rows.filter(x=>!x.provisional&&x[key]).map(x=>x.name);
    disagreements[key]={onlyScalarTrial:over,onlyAlternative:under};
  }
  return {examples:rows.length,trialAccepted:rows.filter(r=>r.provisional).length,disagreements,rows};
}

const word=n=>n.toString(16).padStart(64,'0');
const topic='f9b8bece430c2f37aaf686a6e1839a75ebc6aae33ef6d0f5294d0f8b0690faef';
const raw=s=>{
  check(typeof s==='string'&&s.length<=2*limit&&/^(?:[a-f0-9]{2})*$/.test(s),'bad input bytes');
  return Buffer.from(s,'hex');
};
function classify(bytes){
  let value;
  try{value=decode(bytes)}catch{return {result:'UTF8',scalars:null}}
  const reading=measure(value);
  return {result:reading.provisional?'OK':'TEXT_LENGTH',scalars:reading.scalars};
}
function compareEvent(row,result,input){
  const ok=result==='OK';
  check(row.expected===result&&row.error===(ok?null:'revert')&&row.eventValidated===ok,'wrong outcome');
  if(!ok){
    check(row.textEvent===null&&JSON.stringify(row.before)===JSON.stringify(row.after),'failed action changed state');
    return 0;
  }
  const ev=row.textEvent;
  check(ev?.topicsHex?.length===3&&ev.topicsHex[0]===topic,'wrong text topic');
  const size=input.length;
  check(ev.dataHex===word(32)+word(size)+hex(input).padEnd(64*Math.ceil(size/32),'0'),'different event ABI bytes');
  const recovered=raw(ev.dataHex.slice(128,128+2*size));
  check(compareText(decode(input),recovered).same,'event bytes changed');
  return 1;
}
export function retained(vectors,actions){
  check(vectors.cases.length===22&&actions.utf8Cases.length===22&&actions.textCases.length===9,'case count');
  const labels=new Set();
  let events=0,changed=0;
  for(const [i,c] of vectors.cases.entries()){
    const row=actions.utf8Cases[i],b=raw(c.hex);
    const {result,scalars}=classify(b);
    check(!labels.has(c.label)&&row.label==='utf8_'+c.label&&row.inputHex===c.hex&&
      b.length===c.bytes&&sha(b)===c.sha256&&scalars===c.scalars&&c.expected===result&&
      c.accepted===(result==='OK')&&row.oracleAccepted===c.accepted,'vector mismatch');
    labels.add(c.label);
    events+=compareEvent(row,result,b);
  }
  for(const r of actions.textCases){
    const b=raw(r.signedHex),submitted=raw(r.submittedHex);
    check(!labels.has(r.label)&&keccak256Hex('0x'+hex(b))==='0x'+r.signedTextHashHex,'intent mismatch');
    labels.add(r.label);
    let {result}=classify(submitted);
    if(!b.equals(submitted)){result='TEXT_HASH';changed++}
    // Compare the retained negative fixture only. No new signer check here.
    if(r.label==='wrong_signer')result='SIGNER';
    events+=compareEvent(r,result,submitted);
  }
  check(labels.size===31&&events===15&&changed===2,'coverage');
  return {cases:31,recoveredPayloads:events,rejectedWithUnchangedRecordedState:31-events,
    substitutions:changed,freshSignatures:false,freshEvm:false,independentCustody:false,decision:'OPEN'};
}

const artifacts=[
  ['experiments/c007-utf8/fixtures/utf8_vectors.json','9b1547d45a24430b20a931cb57fe96594658ecddf2e2b5284482e91de17f345d'],
  ['evidence/c007-utf8-runtime-20261108/results.json','14b94efd9de49af4ac4bf77954ffedf8a32e75972e1d9e321f7f063563fcfbdd']
];
export function replay(read){
  const files=artifacts.map(([name,id])=>{
    const raw=read(name);
    check(raw instanceof Uint8Array&&raw.length<=262144&&sha(raw)===id,'wrong retained file');
    return JSON.parse(Buffer.from(raw).toString('utf8'));
  });
  return retained(...files);
}

// Never change the retained files. Exercise the consistency checks with
// disposable copies whose top-level file digests are deliberately bypassed.
export function controls(read){
  const parsed=artifacts.map(([name,id])=>{
    const b=read(name);
    check(b instanceof Uint8Array&&b.length<=262144&&sha(b)===id,'wrong control input');
    return JSON.parse(Buffer.from(b).toString('utf8'));
  });
  retained(...parsed);
  const edits=[
    (v,a)=>a.textCases[1].textEvent.dataHex=a.textCases[2].textEvent.dataHex,
    (v,a)=>a.textCases[2].textEvent.topicsHex[0]='0'.repeat(64),
    (v,a)=>a.textCases[0].signedTextHashHex='0'.repeat(64),
    (v,a)=>a.textCases[4].after.credit2='0',
    (v,a)=>a.utf8Cases[2].eventValidated=true,
    (v,a)=>a.utf8Cases[0].textEvent.dataHex+='00',
    (v,a)=>a.utf8Cases[1].inputHex='',
    v=>v.cases.pop(),
    v=>v.cases[4].accepted=true,
    v=>v.cases[0].scalars=99,
    v=>v.cases[3].hex='e0'
  ];
  for(const edit of edits){
    const copy=structuredClone(parsed);edit(...copy);
    let rejected=false;
    try{retained(...copy)}catch(e){
      rejected=['different event ABI bytes','wrong text topic','intent mismatch',
        'failed action changed state','wrong outcome','vector mismatch','case count'].includes(e.message);
    }
    check(rejected,'changed payload or state slipped through');
  }
  return edits.length;
}
