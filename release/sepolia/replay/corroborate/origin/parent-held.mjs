// The two retained starts remain mandatory. Parent records are an extra
// consistency check under the independently pinned tip, never a new start.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {clock,open,digest,beacon} from './collect.mjs';
import {beforeArchive} from './cold-starts.mjs';
import {acceptLines,bytes,fingerprint,stamp} from './parent-line.mjs';

export async function withParents(a,began){
  assert(a.mode==='parent-starts'&&a.data.length===40,'two line files and pins required');
  const pins=a.data.filter((_,i)=>i%2);
  assert(pins.every(digest)&&new Set(pins).size===20,'distinct station inputs');
  const earlier=await beforeArchive({...a,mode:'cold-starts',data:a.data.slice(0,36)},began);
  // Re-open with the original digests used by both independent readers.
  const read=(i,n)=>{
    const record=open(a.data[i],a.data[i+1],n);
    assert(fingerprint(bytes(record))===a.data[i+1],'different encoding');
    return record;
  };
  const older=[2,10].map(i=>read(i,1024));
  const copies=[36,38].map(i=>read(i,1048576));
  const parentLine=acceptLines(older,earlier,copies,began,a.live);
  const end=clock();
  assert(end>=began&&(!a.live||end<earlier.point.expires),'late parent comparison');
  return {...earlier,parentLine};
}

export async function check([scope,margin,...data]){
  const began=clock(),live=scope==='current',error=Number(margin);
  const root=data.pop(),slot=data.pop();
  assert((live||scope==='historical')&&/^[1-9][0-9]?$/.test(margin)&&error<=60&&
    /^[1-9][0-9]{6,8}$/.test(slot)&&beacon(root),'clock and target');
  const expected={root,slot:Number(slot)};
  const r=await withParents({live,error,expected,mode:'parent-starts',data},began);
  return {scope:live?'TIMELY_COMPARISON_ONLY':'HISTORICAL_ONLY',
    ...r.parentLine,expiresExclusive:r.point.expires,ageAtLastLine:r.parentLine.at-stamp(r.tip.slot),uncertaintySeconds:error,
    reportedCutoff:r.cut,priorComparedAt:r.at,olderPaths:r.paths,tip:r.tip,
    archiveRequests:0,initialTrustEstablished:false,independentCustody:false,
    externalClockAuthenticated:false,operatorIdentityVerified:false,
    builderOutageProved:false,publicTransactions:false,signingEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  check(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Keep both records, conflicts and missing parents. Never replace a retained start.');
    process.exitCode=2;
  });
