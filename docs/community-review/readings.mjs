// Public readings of several revisions. Never reinterpret comments, checks
// or this editor's short descriptions as votes or input to a release flag.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,openSync,constants,fstatSync,closeSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {checked} from './review.mjs';
import {parseBoundedJson} from '../../public/bounded-json.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
const parse=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b),1<<20);
export const readings=parse(readFileSync(new URL('readings.json',import.meta.url)));
const pin=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&!/^0+$/.test(s);
const prefix='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/';
const keys=(obj,wanted)=>assert.deepEqual(Object.keys(obj).sort(),wanted.split(' ').sort());
const source=u=>u.replace(prefix,'https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/')
  .replace(/(?:pull|issues)\/\d+#issuecomment-(\d+)$/,'issues/comments/$1');

// The prior pair can be held separately. This checks one entire ordered
// prefix even after additional records are appended.
export function inventory({data=readings,previous,files}={}){
  const base=checked();
  keys(data,'events round scope');
  assert.equal(data.round,base.round);
  assert.equal(data.scope,'PUBLIC_CONTEXT_ONLY');
  const rows=data.events,ids=new Map(),links=new Set();
  assert(Array.isArray(rows)&&rows.length>0&&rows.length<=500);
  if(previous)assert(Number.isSafeInteger(previous.count)&&previous.count>0&&
    previous.count<=rows.length&&pin(previous.head));
  if(files)assert(Array.isArray(files)&&files.length===rows.length);
  let prior='',head=digest(JSON.stringify(['public-readings/1',base.round]));
  const coverage=new Set();
  for(const [i,e] of rows.entries()){
    keys(e,'at by earlier id kind note rows sha256 url');
    const {id,by,at,url,sha256,rows:where,kind,earlier,note}=e;
    assert(Number.isSafeInteger(id)&&id>0&&!ids.has(id)&&!links.has(url)&&pin(sha256));
    assert(typeof by==='string'&&/^[a-zA-Z0-9-]{1,39}$/.test(by)&&
      typeof url==='string'&&url.startsWith(prefix));
    const tail=url.slice(prefix.length),m=/^(?:pull|issues)\/([1-9]\d{0,9})(?:#issuecomment-([1-9]\d{0,15}))?$/.exec(tail);
    assert(m&&Number(m[2]??m[1])===id&&(m[2]||tail.startsWith('issues/')));
    assert(typeof at==='string'&&new Date(at).toISOString().replace('.000Z','Z')===at&&
      at.length===20&&prior<=at);
    assert(['source-limit','check','process','reading','question','alternative','correction','status'].includes(kind));
    assert(typeof note==='string'&&note.length>=10&&note.length<=440&&!/[\u0000-\u001f]/.test(note));
    assert(Array.isArray(where)&&where.length>0&&new Set(where).size===where.length);
    for(const r of where){assert(base.rows.includes(r));coverage.add(r)}
    if(earlier!==null){
      const older=ids.get(earlier);
      assert(older&&older.by===by&&older.rows.some(r=>where.includes(r))&&older.at<at);
    }
    if(kind==='correction')assert(earlier!==null);
    if(files){
      const item=files[i];
      assert(item.html_url===url&&item.user.login===by&&item.created_at===at&&
        typeof item.body==='string'&&item.body.length<=250000);
      assert.equal(digest(item.body.replace(/\r\n?/g,'\n')),sha256);
    }
    prior=at;
    ids.set(id,e);links.add(url);
    head=digest(JSON.stringify([head,id,by,at,url,sha256,where,kind,earlier,note]));
    if(previous&&i+1===previous.count)assert.equal(head,previous.head);
  }
  assert.deepEqual([...coverage].sort(),base.rows);
  return {scope:'PUBLIC_CONTEXT_ONLY',round:base.round,count:ids.size,head,
    bodiesCompared:files?rows.length:0,priorChecked:!!previous,questions:coverage.size,
    conflictsOpen:base.openConflicts.length,sourceIdentityAuthenticated:false,
    operatorIndependenceProved:false,trialAgreement:false,permanentAgreement:false,releaseAuthorized:false};
}

function input(file){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=fstatSync(fd);
    assert(stat.isFile()&&stat.size>0&&stat.size<=1048576);
    const buf=readFileSync(fd);
    assert.equal(buf.length,stat.size);
    return parse(buf);
  }finally{closeSync(fd)}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    if(args[0]==='--urls'){
      assert.equal(args.length,1);inventory();
      for(const row of readings.events)console.log(source(row.url));
    }else{
      const previous=args[0]==='--prior'?{count:Number(args[1]),head:args[2]}:undefined;
      if(previous){
        assert(/^[1-9]\d{0,2}$/.test(args[1]));
        args.splice(0,3);
      }
      assert(!args.length||args[0]==='--records'&&args.length===readings.events.length+1);
      const files=args.length?args.slice(1).map(input):undefined;
      console.log(JSON.stringify(inventory({previous,files}),null,2));
    }
  }catch{
    console.error('INCOMPLETE. Recheck cited records, independent prefix, order, round and current source files.');
    process.exitCode=2;
  }
}
