// Last resort for two *different* damaged stores. Never use the output
// as either holder's independent response. No network, name or secret
// enters the index, loss assessment or joint replay.
import {Buffer} from 'node:buffer';
import {need} from '../state/trie.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {unpack} from './recover.mjs';
import {names,bytes,encode,digest,rebuild} from './range-reader.mjs';
import {retainIntervals,compareAfterLoss} from './segments.mjs';
import {manifest} from './mixed-reader.mjs';
import {project} from './reading-model.mjs';
import {distinct,pin} from './custody-visit.mjs';

const schema='caw/local-loss-index/1';
const same=(a,b)=>encode(a).equals(encode(b));
const budget=i=>i===0?64:8<<20;
const flags={soloRecovery:false,independentCustody:false,initialTrustEstablished:false,
  selectedNameRequested:false,builderOutageProved:false,publicFinality:false,
  transactionAssociation:false,transactionReplay:false,eligibleForWitness:false,
  signingEnabled:false,signingAuthorityRecovered:false,release:false};

function program(plan){
  const {points,latest,itinerary}=plan;
  need(manifest(points,latest)===itinerary&&points.every(x=>x.held===undefined),
    'outside points must stand apart from the responses');
}
function checkSide(side){need(side==='a'||side==='b','different archive layouts')}
function decode(raw,max){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=max,'bounded private record');
  const value=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),max);
  need(encode(value).equals(raw),'private record bytes changed');
  return value;
}
function inspect(plan,side,files,allowLoss){
  checkSide(side);
  need(Array.isArray(files)&&files.length===(side==='a'?1:plan.points.length),'interval count');
  let total=0;
  for(const list of files){
    need(Array.isArray(list)&&list.length===names.length,'file slots');
    for(const [i,raw] of list.entries()){
      if(allowLoss&&raw===null)continue;
      need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=budget(i),'response size');
      total+=raw.length;
      need(total<=64<<20,'input limit');
    }
  }
}
const intervals=(plan,files)=>plan.points.map((p,i)=>({...p,held:files[i]}));
function whole(plan,inputs){
  const {settings,round}=plan.points.at(-1);
  return rebuild(inputs,settings,round,plan.latest);
}

// These hashes have to open the *original* inventory commitments. An
// index made from different answers is useless even with the right counts.
function validate(plan,side,piece){
  const {files,index,original,receiptPin}=piece;
  inspect(plan,side,files,true);
  const record=decode(original,8192),details=decode(index,16384);
  need(pin(receiptPin)&&bytes(original)===receiptPin,'unrecognized earlier receipt');
  const {rows}=details;
  need(Array.isArray(rows)&&rows.length===files.length&&
    same(details,{schema,side,itinerary:plan.itinerary,receiptPin,rows}),'wrong index');
  const gaps=[];
  let total=0;
  for(const [n,entry] of rows.entries()){
    need(Array.isArray(entry)&&entry.length===names.length,'incomplete index');
    for(const [i,row] of entry.entries()){
      need(Array.isArray(row)&&row.length===3&&row[0]===names[i]&&
        Number.isSafeInteger(row[1])&&row[1]>0&&row[1]<=budget(i)&&pin(row[2]),'invalid file description');
      total+=row[1];need(total<=64<<20,'index size');
      const raw=files[n][i];
      if(raw===null)gaps.push([n,i]);
      else need(row[1]===raw.length&&row[2]===bytes(raw),'surviving file changed. preserve both versions');
    }
  }
  if(side==='a'){
    need(record.schema==='caw/local-range-receipt/1'&&record.reference===plan.latest&&
      record.backup===digest(['caw/held-range/1',rows[0]])&&pin(record.result),'first inventory');
  }else{
    const inventory=plan.points.map(({settings,round,reference},i)=>
      [settings.end,settings.origin,settings.binding,round,reference,rows[i]]);
    need(record.schema==='caw/held-intervals/1'&&record.latest===plan.latest&&
      record.original===digest(['caw/held-intervals/1',inventory])&&pin(record.matched),'second inventory');
    need(record.stops?.at(-1)?.result&&record.stops.length===plan.points.length,'checkpoint count');
  }
  return {record,gaps};
}

// Make this private index on each healthy station before the outage.
// Keep the original receipt and its independently held pin separately.
export function indexFor(plan,side,files,original,receiptPin){
  program(plan);inspect(plan,side,files,false);
  const rows=files.map(list=>list.map((raw,i)=>[names[i],raw.length,bytes(raw)]));
  const index=encode({schema,side,itinerary:plan.itinerary,receiptPin,rows});
  validate(plan,side,{files,index,original,receiptPin});
  const prior=side==='a'?whole(plan,files[0]).receipt:
    retainIntervals(intervals(plan,files),plan.latest).record;
  need(encode(prior).equals(original),'retain an already checked archive');
  return index;
}
function assess(plan,a,b){
  program(plan);
  distinct([plan.itinerary,plan.latest,a.receiptPin,b.receiptPin]);
  const x=validate(plan,'a',a),y=validate(plan,'b',b);
  need(x.record.result===y.record.stops.at(-1).result,'different original results');
  need(x.gaps.length&&y.gaps.length,'use the intact holder directly');
  // A terminal proof cannot replace an intermediate proof. In every
  // position prefer the surviving original, even if another source is easier.
  const missing=y.gaps.filter(([n,i])=>!a.files[0][i]||(i>=3&&n<b.files.length-1));
  const report={scope:'LOCAL_JOINT_INVENTORY_ONLY',missingA:x.gaps.length,missingB:y.gaps.length,
    unavailable:missing.length,attemptPossible:!missing.length,completeRecovery:false,...flags};
  return {x,y,report};
}
export function losses(plan,a,b){return assess(plan,a,b).report}

function fromBlockColumn(sets,first,last,which){
  const lines=[];
  for(let i=first;i<=last;i++){
    const rows=sets.get(i);
    if(!rows&&which===2)continue; // Empty heights are rechecked against their headers.
    need(rows?.length===1,'absent or ambiguous ordinary source');
    lines.push(encode(rows[0]));
  }
  return lines.length?Buffer.concat(lines):encode([]);
}
function substitute(plan,left,right){
  const end=plan.points.at(-1).settings.end,columns=new Map();
  const second=right.map((list,n)=>list.map((raw,i)=>{
    if(raw!==null)return raw;
    if(i!==1&&i!==2)return left[i];
    if(!columns.has(i)){
      const source=unpack([left[i]],end);
      columns.set(i,i===1?source.blocks:source.batches);
    }
    return fromBlockColumn(columns.get(i),n?plan.points[n-1].settings.end+1:1,plan.points[n].settings.end,i);
  }));
  const first=left.map((raw,i)=>{
    if(raw!==null)return raw;
    if(i!==1&&i!==2)return second.at(-1)[i];
    const parts=second.flatMap(r=>[r[i],Buffer.from('\n')]);
    need(parts.reduce((sum,x)=>sum+x.length,0)-1<=budget(i),'whole column bound');
    return Buffer.concat(parts.slice(0,-1));
  });
  return {first,second};
}

export function joint(plan,a,b){
  const {x,y,report}=assess(plan,a,b);
  need(report.attemptPossible,'incomplete history or missing state proof. stop before selection');
  const {first,second}=substitute(plan,a.files[0],b.files);
  const left=whole(plan,first);
  need(left.receipt.result===x.record.result,'whole history differs');
  const parts=intervals(plan,second);
  const other=compareAfterLoss(parts,plan.latest,b.original,b.receiptPin);
  need(same(left.blockTimes,other.blockTimes)&&same(left.book,other.book)&&left.report.positiveFiveComponentTransfers>0,
    'full result disagrees or no funded change');
  const counts={...report,scope:'LOCAL_JOINT_RECONSTRUCTION_ONLY',receipts:left.report.receiptCount,
    blocks:left.report.blocks,checks:y.record.stops.length,accountsCompared:true,
    reconstructedHistory:true,completeRecovery:false};
  function read(select){
    const spelling=select();
    const account=left.byName(spelling);
    need(account.changes.some(c=>c.funded&&c.writerAtPriorEpoch&&
      ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n)),
      'selected account needs a funded handoff');
    const view=project(left.book,account,plan.points.at(-1).settings.binding);
    const {checkpoints,...again}=other.page(spelling);
    need(same(view,again),'different selected histories');
    return {...view,checkpoints,jointRecovery:true};
  }
  return {counts,read,blockTimes:left.blockTimes};
}
