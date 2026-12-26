// Offline review aid. No network, credentials, signatures, vote counting or
// right to release. A local file cannot establish anyone's identity or intent.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,openSync,constants,fstatSync,closeSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../public/bounded-json.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const sources=['manifesto-pinned.md','r2-message.txt','SPEC_CONFLICTS.md'];
const pinnedFile=name=>readFileSync(new URL(name,import.meta.url));
export const roundFile=pinnedFile('round.json');
const reviewer=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(s);
const link=s=>typeof s==='string'&&
  /^https:\/\/github\.com\/Xubu-Trad\/cawmmunity\.caw-decentralized-social\/(?:pull|issues)\/[1-9]\d{0,11}#(?:issuecomment-|discussion_r|pullrequestreview-)[1-9]\d{0,16}$/.test(s);
const hash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&!/^0+$/.test(s);
const exact=(x,fields)=>assert.deepEqual(Object.keys(x).sort(),fields.split(' ').sort());
const readJSON=buf=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(buf));
function localFile(file){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=fstatSync(fd);
    assert(s.isFile()&&s.size>0&&s.size<=1048576);
    const data=readFileSync(fd);
    assert.equal(data.length,s.size);
    return data;
  }finally{closeSync(fd)}
}
export function checked(data=roundFile){
  const r=readJSON(data);
  exact(r,'format scope researchRevision draftSHA256 pinnedSources rows context');
  assert.equal(r.scope,'LOCAL_PROPOSAL_ONLY');
  assert.equal(r.format,'caw-public-review-1');
  assert.match(r.researchRevision,/^[0-9a-f]{40}$/);
  assert(hash(r.draftSHA256));
  assert.deepEqual(Object.keys(r.pinnedSources),sources);
  for(const k of sources)assert.equal(sha(pinnedFile('../../sources/'+(k===sources[2]?'':'primary/')+k)),r.pinnedSources[k]);
  const required=Array.from({length:16},(_,i)=>'C-'+String(i+1).padStart(3,'0'));
  const register=pinnedFile('../../sources/SPEC_CONFLICTS.md').toString('utf8');
  assert.deepEqual([...register.matchAll(/^## (C-\d{3})\s*$/gm)].map(x=>x[1]),required);
  const refs=new Set();
  assert.equal(r.rows.length,14);
  for(const [i,row] of r.rows.entries()){
    exact(row,'id conflicts source proposal other trial permanent');
    assert.equal(row.id,String(i+1).padStart(2,'0'));
    for(const v of [row.proposal,row.other,row.source])assert(typeof v==='string'&&v.trim().length>1);
    assert.equal(row.trial,'OPEN');
    assert.equal(row.permanent,'OPEN');
    assert(Array.isArray(row.conflicts)&&row.conflicts.length>0&&row.conflicts.length===new Set(row.conflicts).size);
    row.conflicts.forEach(c=>refs.add(c));
  }
  assert.deepEqual([...refs].sort(),required);
  const links=new Set();
  for(const c of r.context){
    exact(c,'row reviewer link limit');
    assert(r.rows.some(x=>x.id===c.row)&&reviewer(c.reviewer)&&link(c.link)&&!links.has(c.link));
    assert(typeof c.limit==='string'&&c.limit.length>10);
    links.add(c.link);
  }
  return {round:sha(data),candidate:r.researchRevision,draft:r.draftSHA256,rows:r.rows.map(x=>x.id),
    openConflicts:required,contextReports:links.size};
}

// Verify a public transcript against a separately retained starting round
// and an earlier event count and digest. Context links cannot be recycled
// as endorsements. Applied only to this version of the proposed procedure.
export function audit(entries,round,previousCount=0,previous=round){
  const info=checked();
  assert.equal(round,info.round);
  assert(Array.isArray(entries)&&entries.length<=1000&&Number.isSafeInteger(previousCount)&&
    previousCount>=0&&previousCount<=entries.length&&hash(previous));
  // A PR discussion has both issues/N and pull/N routes. The same
  // GitHub comment cannot enter twice or turn into a different vote.
  const key=s=>s.slice(s.indexOf('#')+1);
  const context=readJSON(pinnedFile('readings.json'));
  assert.equal(context.scope,'PUBLIC_CONTEXT_ONLY');
  assert.equal(context.round,round);
  const used=new Set(readJSON(roundFile).context.map(x=>key(x.link)));
  for(const event of context.events)if(event.url.includes('#'))used.add(key(event.url));
  const open=new Map();
  let head=round;
  if(!previousCount)assert.equal(previous,round);
  for(const [i,e] of entries.entries()){
    exact(e,'round prior row scope kind by link repliesTo');
    assert(e.round===round&&e.prior===head&&info.rows.includes(e.row)&&['trial','permanent','process'].includes(e.scope));
    assert(reviewer(e.by)&&link(e.link)&&!used.has(key(e.link)));
    assert(['objection','response','withdrawal','support','reproduction','failure','abstention'].includes(e.kind));
    used.add(key(e.link));
    if(['response','withdrawal'].includes(e.kind)){
      const original=open.get(e.repliesTo);
      assert(original&&original.row===e.row&&original.scope===e.scope);
      if(e.kind==='withdrawal'){
        assert.equal(original.kind,'objection');
        assert.equal(original.by.toLowerCase(),e.by.toLowerCase());
        open.delete(e.repliesTo);
      }
    }else{
      assert.equal(e.repliesTo,null);
      if(e.kind==='objection'||e.kind==='failure')open.set(e.link,e);
    }
    head=sha(JSON.stringify(['caw/feedback/1',round,head,i,e.row,e.scope,e.kind,e.by,e.link,e.repliesTo]));
    if(previousCount===i+1)assert.equal(head,previous);
  }
  return {...info,entries:entries.length,head,stillFlagged:[...open.keys()],
    identityChecked:false,linksChecked:false,communityAgreementEstablished:false,releaseAuthorized:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const a=process.argv.slice(2),r=checked();
    let out;
    if(!a.length)out=audit([],r.round);
    else if(a[0]==='--check-draft'){
      assert.equal(a.length,3);
      assert.equal(a[1],r.candidate);
      assert.equal(sha(localFile(a[2])),r.draft);
      out={suppliedDraftMatched:true,revisionLabelOnly:true,releaseAuthorized:false};
    }else{
      assert(a[0]==='--feedback'&&a.length===5&&/^(0|[1-9][0-9]{0,3})$/.test(a[3]));
      out=audit(readJSON(localFile(a[1])),a[2],Number(a[3]),a[4]);
    }
    console.log(JSON.stringify(out,null,2));
  }catch{console.error('INCOMPLETE. Recheck sources, revision, feedback, prior head and objections.');process.exitCode=2}
}
