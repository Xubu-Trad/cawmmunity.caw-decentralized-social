// A reader of public release records for this historical comparison only.
// This file has no HTTP client. Never give it operator data or a credential.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../../public/bounded-json.mjs';

const project='Xubu-Trad/cawmmunity.caw-decentralized-social';
const api='https://api.github.com/repos/'+project+'/issues/';
const pull='https://github.com/'+project+'/pull/';
export const earlyId=7900929267;
const limit=65536;
const sha=b=>createHash('sha256').update(b).digest('hex');
const positive=n=>Number.isSafeInteger(n)&&n>0;
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&s!=='0'.repeat(64);
const stamp=slot=>1655733600+slot*12;
const error=15;

function readTime(raw){
  assert(typeof raw==='string'&&/^20[0-9]{2}(-[0-9]{2}){2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/.test(raw));
  const ms=Date.parse(raw);
  assert(Number.isSafeInteger(ms)&&new Date(ms).toISOString()===raw.slice(0,-1)+'.000Z');
  return ms/1000;
}

// Retain only the public comment number, body checksum, platform times
// and file commitments. A change anywhere in the text invalidates a match.
export function publication(bytes,id){
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit&&positive(id));
  const c=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),limit);
  const issue=id===earlyId?82:115;
  assert(c.id===id&&c.url===api+'comments/'+id&&c.issue_url===api+issue&&
    c.html_url===pull+issue+'#issuecomment-'+id,'different publication');
  // Only the #115 records are our posts. No external handle, device or
  // account identifier is required or kept for the earlier public veto.
  if(issue===115)assert(c.user?.login==='Xubu-Trad'&&c.user?.id===172949204);
  assert(c.minimized==null||c.minimized===false,'unavailable publication');
  const created=readTime(c.created_at),updated=readTime(c.updated_at);
  assert(updated>=created,'edit precedes creation');
  assert(typeof c.body==='string'&&c.body.isWellFormed()&&Buffer.byteLength(c.body)<=16384);
  if(issue===82){
    const roots=[...c.body.matchAll(/\x60(0x[a-f0-9]{64})\x60/g)].map(m=>m[1]);
    assert(roots.length===3&&new Set(roots).size===3&&roots.every(r=>digest(r.slice(2))));
    return {id,created,updated,bodySha256:sha(c.body),roots};
  }
  const pins=[...c.body.matchAll(/\x60([a-f0-9]{64})\x60/g)].map(m=>m[1]);
  assert(pins.length>=1&&pins.length<=3&&pins.every(digest)&&new Set(pins).size===pins.length);
  return {id,created,updated,bodySha256:sha(c.body),pins};
}

// The optional raw REST response is compared with an earlier, separately
// retained reading. A supplied file on its own is never a timestamp proof.
export function samePublication(bytes,retained){
  const seen=publication(bytes,retained.id);
  assert.deepEqual(seen,retained,'publication changed');
  return seen;
}

// The chronology is checked against the same observation files replayed
// by the consensus readers. Do not turn the posted date into a new vote.
export function measure(retained,record){
  const {id,created,updated,bodySha256,pins}=retained;
  const {files,posted,slot,ended,periodChange}=record;
  assert(positive(id)&&positive(created)&&positive(updated)&&created<=updated&&digest(bodySha256));
  assert(Array.isArray(pins)&&pins.length>=1&&pins.length<=3&&pins.every(digest));
  assert(new Set(pins).size===pins.length);
  assert(Array.isArray(files)&&files.every(b=>Buffer.isBuffer(b)&&b.length>0));
  assert.deepEqual(pins,files.map(sha),'different retained bytes');
  assert(positive(slot)&&slot<=100000000&&positive(ended)&&ended>=stamp(slot));
  assert(positive(posted)&&posted===updated,'use the reported update time');
  const afterCapture=posted-error-(ended+error);
  assert(afterCapture>0,'publication overlaps collection');
  const cutoff=stamp(slot)+1800;
  const beforeExpiry=cutoff-(posted+error);
  assert(beforeExpiry>0,'published too late');
  let beforeChange=null;
  if(periodChange!==null){
    assert(periodChange===(Math.floor(slot/8192)+1)*8192,'wrong committee change');
    beforeChange=stamp(periodChange)-(posted+error);
    assert(beforeChange>0,'not before the period change');
  }
  return {id,posted,edited:created!==updated,files:pins.length,
    afterCapture,beforeExpiry,beforeChange};
}

export function chronology(notices,records){
  assert(Array.isArray(notices)&&Array.isArray(records)&&records.length>0&&records.length===notices.length);
  const rows=records.map((r,i)=>measure(notices[i],r));
  assert(new Set(rows.map(x=>x.id)).size===rows.length,'reused publication');
  for(let i=1;i<rows.length;i++){
    assert(rows[i-1].posted+error<rows[i].posted-error,'publication order');
    assert(records[i-1].slot<records[i].slot,'slot order');
  }
  return {scope:'HISTORICAL_PUBLICATION_ORDER_ONLY',allowanceSeconds:error,rows,
    offlineProofOfOrigin:false,independentTimeProved:false,independentCustody:false,
    initialTrustEstablished:false,additionalIndependentConfirmations:0,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [, ,id,mode,...extra]=process.argv;
    assert(!extra.length&&(mode===undefined||mode==='compare')&&typeof id==='string'&&/^[1-9][0-9]{0,14}$/.test(id));
    const parts=[];
    let total=0;
    for await(const chunk of process.stdin){
      assert(Buffer.isBuffer(chunk)&&(total+=chunk.length)<=limit);
      parts.push(chunk);
    }
    const bytes=Buffer.concat(parts);
    if(mode==='compare'){
      const kept=parseBoundedJson(readFileSync(new URL('public-records.json',import.meta.url),'utf8'),limit);
      const rows=kept.filter(r=>r.id===Number(id));
      assert.equal(rows.length,1);
      samePublication(bytes,rows[0]);
      console.log('PUBLIC_RECORD_MATCH '+id+' initialTrust=false independentCustody=false');
    }else{
      console.log(JSON.stringify(publication(bytes,Number(id))));
    }
  }catch{
    console.error('INCOMPLETE. Check the public comment, source, format and time.');
    process.exitCode=2;
  }
}
