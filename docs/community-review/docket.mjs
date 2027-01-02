// A reader for review records. No counting, identity assertion, vote,
// deployment hook, signature, privileged moderator or network connection.
import assert from 'node:assert/strict';
import {readFileSync,openSync,constants,fstatSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../public/bounded-json.mjs';
import {audit,checked,roundFile} from './review.mjs';
import {inventory,readings} from './readings.mjs';

const hash=x=>createHash('sha256').update(x).digest('hex');
const entryKey=x=>hash(JSON.stringify(x));
const decode=b=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(b),1<<20);
const exact=(obj,list)=>assert.deepEqual(Object.keys(obj).sort(),list.split(' ').sort());
const round='9de0f40c10143465d45448921d918582e30676ac2fcd156484b70f0effafeef8';
const earlier={"count":33,"head":"9c1eeb3bc659f6d488e7b3dc64929de1ce9dee88f72a15781f1a3f5fc490d804"};
const december26={"count":43,"head":"953fd3a70b2fb5c49b9f9dae0797193072cddd55392858f6cc770cfa320322f4"};
const prior54={"count":54,"head":"15002f301e71c805c6a03658adac9a70f90a1b5eeee91ccf5ebfa24f2eeba514"};
const december31={"count":71,"head":"b06390514d849ab84e1d22144209e195f658c8eeb958551c0ccd7c036fd84dae"};
const current={"count":72,"head":"638eb96587c7e6fefffc97fe82091ac4317b578a43a37daa89eb192670cf87b2"};
const scopes=['process','trial','permanent'];
export const start=()=>({count:0,head:entryKey(['public-record/1',round])});

// Public comment exports are reviewed offline. Never include credentials
// or private station records. Every exported body is compared to the
// earlier transcript if its position is covered by the retained prefix.
export function docket(entries=[],records=[],previous=start()){
  inventory({previous:earlier});
  inventory({previous:december26});
  inventory({previous:prior54});
  inventory({previous:december31});
  const proposal=checked(),context=inventory({previous:current});
  assert.equal(proposal.round,round);
  assert.equal(context.count,current.count);
  assert.equal(context.head,current.head);
  exact(previous,'count head');
  const pin=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)&&!/^0+$/.test(h);
  assert(Array.isArray(records)&&records.length===entries.length&&pin(previous.head)&&
    Number.isSafeInteger(previous.count)&&previous.count>=0&&previous.count<=entries.length);
  const transcript=audit(entries,round),held=new Set(transcript.stillFlagged);
  let head=start().head,priorTime='';
  if(!previous.count)assert.equal(previous.head,head);
  const history=entries.map((e,i)=>{
    const r=records[i];
    exact(r,'html_url login created_at body');
    const at=r.created_at,link=r.html_url;
    assert(link===e.link&&r.login===e.by&&typeof at==='string'&&at.length===20&&
      new Date(at).toISOString().replace('.000Z','Z')===at&&priorTime<=at&&
      typeof r.body==='string'&&r.body.trim().length>0&&r.body.length<=250000,'source record');
    priorTime=at;
    const sha256=hash(r.body.replace(/\r\n?/g,'\n'));
    head=entryKey([head,e.prior,e.row,e.scope,e.kind,e.by,link,e.repliesTo,at,sha256]);
    if(i+1===previous.count)assert.equal(previous.head,head,'earlier transcript changed');
    return {position:i+1,row:e.row,scope:e.scope,kind:e.kind,by:e.by,link,
      repliesTo:e.repliesTo,at,sha256,unresolved:held.has(link)};
  });
  const rows=decode(roundFile).rows.map(row=>{
    const related=readings.events.filter(x=>x.rows.includes(row.id)).map(x=>x.id);
    const checks=scopes.map(scope=>{
      const items=history.filter(x=>x.row===row.id&&x.scope===scope);
      return {scope,status:'OPEN',events:items.map(x=>x.position),
        flagged:items.filter(x=>x.unresolved).map(x=>x.position)};
    });
    return {...row,context:related,checks};
  });
  return {scope:'PUBLIC_REVIEW_ONLY',round,candidate:proposal.candidate,draft:proposal.draft,
    context:{count:current.count,head:current.head},transcript:{count:entries.length,head},
    priorChecked:previous.count>0,unresolved:transcript.stillFlagged,history,rows,
    publicBodiesAuthenticated:false,identityChecked:false,procedureAgreed:false,
    communityAgreementEstablished:false,releaseAuthorized:false};
}

function file(path){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=fstatSync(fd);
    assert(s.isFile()&&s.size>0&&s.size<=1<<20);
    const b=readFileSync(fd);
    assert.equal(b.length,s.size);
    return decode(b);
  }finally{closeSync(fd)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    assert(!args.length||(args.length===4&&/^(0|[1-9][0-9]{0,3})$/.test(args[2])));
    const result=args.length?docket(file(args[0]),file(args[1]),{count:Number(args[2]),head:args[3]}):docket();
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('INCOMPLETE. Keep the earlier public records, unresolved objections and evidence of any difference.');
    process.exitCode=2;
  }
}
