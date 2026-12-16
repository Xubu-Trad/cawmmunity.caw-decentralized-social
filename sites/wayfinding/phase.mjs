// Edition-specific version of ../reader-review/phase.mjs, called by workers.mjs only. Each invocation runs an isolated step on generated records.
import {DatabaseSync,backup} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const base='https://cawmmunity.tech';
const phase=process.argv[2];
assert.ok(['seed','read-new','rollback','forward'].includes(phase));
const current=['seed','rollback'].includes(phase);
const pair=process.argv[3];
const routes={englishGuide:['tech11','codes-E'],englishJournal:['tech-E','codes14'],englishBoth:['tech-E','codes-E'],
              firstOverEnglish:['tech-E','codes-A'],reverseOverEnglish:['tech-A','codes-E'],guide:['tech11','codes-A'],journal:['tech-A','codes14'],matched:['tech-P','codes-P'],
              guideThenJournal:['tech-P','codes-A'],journalThenGuide:['tech-A','codes-P']};
assert.ok(Object.hasOwn(routes,pair));
const [tech,codes]=current?['tech11','codes14']:routes[pair];
const record={phase,tech,codes,callsOutsideWorker:0};
globalThis.fetch=()=>{record.callsOutsideWorker++;throw Error('no external requests in this exercise')};
const load=async f=>(await import(pathToFileURL(resolve(f+'.mjs')).href)).default;
const community=await load(tech),guide=await load(codes);
const picture=readFileSync('two-pixel.txt','utf8');
const memo=(file,v)=>writeFileSync(file+'.json',JSON.stringify(v),{flag:'wx'});
const recall=file=>JSON.parse(readFileSync(file+'.json','utf8'));
// Reuse the #91 fixture transport, DB adapter and full logical snapshots verbatim.
const connect=db=>({
  batch(items){
    db.exec('BEGIN');
    try{const rs=items.map(x=>x.run());db.exec('COMMIT');return rs;}
    catch(e){db.exec('ROLLBACK');throw e;}
  },
  prepare(sql){
    const q=db.prepare(sql);
    return {bind:(...a)=>({
      first:()=>q.get(...a)??null,all:()=>({results:q.all(...a)}),run:()=>({meta:q.run(...a)})
    })};
  }
});
const tables=['flock','hunters','marks','notes'];
function snapshot(db){
  assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map(r=>r.integrity_check),['ok']);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const all={schema:db.prepare("SELECT name,sql FROM sqlite_schema ORDER BY type,name").all()};
  for(const name of tables)all[name]=db.prepare('SELECT * FROM '+name+(name==='flock'?' ORDER BY 1,2':' ORDER BY 1,2,3')).all();
  return Object.fromEntries(Object.entries(all).map(([n,rows])=>[n,[rows.length,sha(JSON.stringify(rows))]]));
}
function portal(worker,db,user){
  return async (data=null,status=200,path='/api/flock',url=base,origin=base)=>{
    const headers=new Headers();
    // A synthetic gateway sets identity from a named fixture. The web
    // request has no parameter that maps to an authenticated user ID.
    if(user)headers.set('oai-authenticated-user-id','offline-principal-'+user);
    if(data){headers.set('origin',origin);headers.set('content-type','application/json');}
    const res=await worker.fetch(new Request(url+path,{method:data?'POST':'GET',headers,
      body:data?JSON.stringify(data):undefined}),{DB:connect(db)});
    assert.equal(res.status,status,JSON.stringify({action:data?.action,status,path}));
    assert.match(res.headers.get('cache-control')||'',/no-store/);
    if(res.headers.get('content-type')==='image/jpeg')return Buffer.from(await res.arrayBuffer());
    return res.headers.get('content-type')?.startsWith('application/json')?res.json():null;
  };
}
const profile=name=>({action:'profile',name,portrait:null,about:'یک نمونه · 読む · café'});
const message=(body,parent=null)=>({action:'publish',body,parent,board:'general',ticket:randomUUID()});

// No public calls. Real worker code receives local Request objects and a disposable database.
const indexes=[];
for (const [site,app] of [['tech',community],['codes',guide]]){
  const url='https://cawmmunity.'+site+'/';
  const res=await app.fetch(new Request(url),{});
  assert.equal(res.status,200);
  const page=Buffer.from(await res.arrayBuffer());
  const original=(site==='tech'?tech==='tech11':codes==='codes14');
  if(original)assert.equal(sha(page),site==='tech'?'05a958f852ef29ca27c4b386e6771047016f9b0c148f867fa441d218cbc1eecf':'82268a438c026c65610a4086651c2be2b05a74d6a1d1a40f58266bfa12bad98e');
  const variant=site==='tech'?tech:codes;
  if(!original){
    const pin=recall('pages')[variant];
    assert.equal(sha(page),pin.index);
    assert.equal(sha(readFileSync(variant+'.mjs')),pin.worker);
    assert.ok(page.includes('id="gate"'));
    assert.ok(page.includes(pin.edition+' · '+pin.commit.slice(0,10)));
  }
  assert.equal(page.includes('src="reading.js"'),!original && !variant.endsWith('-E'));
  indexes.push(sha(page));
  if (site==='codes')assert.equal((await app.fetch(new Request(url+'api/flock'),{})).status,404);
}
record.pageHashes=indexes;
const p1='بعد از باران · 雨上がり · lluvia',r1='Una primera respuesta';
const p2='庭 · segunda entrada · درخت',r2='葉が光る';
const p3='The old reader is back',about='声 · mañana · دفترچه';
const ref=(id,after=0)=>({action:'export',id,after});
const photo=id=>'/api/photo/'+id+'/0';
const post=(s,alt)=>({...message(s),photos:[{alt,data:picture}]});
const draft=phase==='seed';
const state=draft?{}:recall(phase==='read-new'?'seed':phase==='rollback'?'read-new':'rollback');
const source='generated.db',backupName='original-backup.db',stage='disposable-restored.db';
if(draft){
  assert.ok(!existsSync(source)&&!existsSync(backupName)&&!existsSync(stage));
}else{
  assert.equal(sha(readFileSync(backupName)),state.originalBackup);
  assert.equal(sha(readFileSync(source)),state.originalDb);
}
if(phase==='read-new'){
  const before=new DatabaseSync(backupName,{readOnly:true});
  assert.deepEqual(snapshot(before),state.all);
  assert.ok(!existsSync(stage));
  await backup(before,stage);
  before.close();
  record.restored=true;
}
if(!draft)assert.ok(existsSync(stage));
const db=new DatabaseSync(draft?source:stage);
db.exec('PRAGMA foreign_keys=ON');
const a=portal(community,db,'a'),b=portal(community,db,'b'),c=portal(community,db,'c'),guest=portal(community,db);
const save=()=>{state.all=snapshot(db);record.rows=Object.fromEntries(tables.map(t=>[t,state.all[t][0]]))};
const restart=async()=>{
  assert.deepEqual(snapshot(db),state.all);
  assert.equal((await guest()).signedIn,false);
  assert.equal((await guest()).me,null);
  for(const [account,id,last] of [[a,state.amber,state.exportA],[b,state.indigo,state.exportB]]){
    assert.equal((await account()).me.id,id);
    assert.deepEqual(await account(ref(id)),last);
  }
  assert.equal((await guest(null,200,photo(state.post))).toString('base64'),state.exportA.note.photos[0]);
  record.equalOnReopen=true;
};
if (draft){
  for(const name of ['0000_flock.sql','0001_note_photos.sql'])db.exec(readFileSync(name,'utf8'));
  await a({...profile('amber'),portrait:picture});
  await b(profile('indigo'));
  state.amber=(await a()).me.id;state.indigo=(await b()).me.id;
  state.article=post(p1,'white garden');
  await a(state.article);
  state.post=(await a(ref(state.amber))).note.id;
  await b(message(r1,state.post));
  await b({action:'follow',id:state.amber,on:true});
  for(const action of ['like','recaw'])await b({action,id:state.post,on:true});
  state.exportA=await a(ref(state.amber));state.exportB=await b(ref(state.indigo));
  assert.equal(state.exportA.note.body,p1);assert.equal(state.exportA.profile.portrait,picture);
  assert.equal(state.exportB.note.parent,state.post);assert.equal(state.exportB.note.body,r1);
  assert.deepEqual(state.exportB.following,['amber']);assert.equal(state.exportB.reactions.length,2);
  save();await backup(db,backupName);db.close();
  state.originalBackup=sha(readFileSync(backupName));state.originalDb=sha(readFileSync(source));
  record.backupTaken=true;
}else if(phase==='read-new'){
  await restart();
  await a(state.article);
  await b(ref(state.amber),409);await guest(profile('guest'),401);
  assert.deepEqual(snapshot(db),state.all);
  record.noDuplicate=true;
  await c(profile('vale'));state.vale=(await c()).me.id;
  await b({...profile('indigo'),about});
  state.second=post(p2,'しずく · gota · قطره');
  await c(state.second);state.exportC=await c(ref(state.vale));
  state.next=state.exportC.note.id;
  await a(message(r2,state.next));
  await a({action:'like',id:state.next,on:true});
  await c({action:'follow',id:state.indigo,on:true});
  state.exportC=await c(ref(state.vale));state.exportB=await b(ref(state.indigo));state.exportA=await a(ref(state.amber));
  state.after=await a(ref(state.amber,state.post));
  assert.equal(state.after.note.parent,state.next);assert.equal(state.after.note.body,r2);
  assert.equal(state.exportB.profile.about,about);
  save();db.close();
}else if(phase==='rollback'){
  await restart();
  assert.deepEqual(await c(ref(state.vale)),state.exportC);
  assert.deepEqual(await a(ref(state.amber,state.post)),state.after);
  assert.equal(state.exportC.note.body,p2);
  assert.equal((await guest(null,200,photo(state.next))).toString('base64'),state.exportC.note.photos[0]);
  await c(state.second);assert.deepEqual(snapshot(db),state.all);
  record.postUpgradeWritesRetained=true;
  await b(message(p3,state.next));
  state.third=await b(ref(state.indigo,state.exportB.note.id));
  assert.equal(state.third.note.body,p3);assert.equal(state.third.note.parent,state.next);
  save();db.close();
}else{
  await restart();
  assert.deepEqual(await b(ref(state.indigo,state.exportB.note.id)),state.third);
  assert.deepEqual(await c(ref(state.vale)),state.exportC);
  assert.deepEqual(await a(ref(state.amber,state.post)),state.after);
  record.rollbackWritesRetained=true;
  await a({action:'erase',id:state.amber,confirm:'amber'});
  assert.equal((await a()).me,null);await guest(null,404,photo(state.post));
  await a(profile('amber'));
  const newcomer=(await a()).me.id;
  assert.notEqual(newcomer,state.amber);
  assert.equal((await a(ref(newcomer))).note,null);
  assert.equal((await b(ref(state.indigo))).note.body,r1);
  assert.deepEqual(await c(ref(state.vale)),state.exportC);
  assert.deepEqual(await b(ref(state.indigo,state.exportB.note.id)),state.third);
  record.erasedProfileSeparate=true;
  save();db.close();
}
assert.equal(sha(readFileSync(backupName)),state.originalBackup);
assert.equal(sha(readFileSync(source)),state.originalDb);
record.untouchedOriginalAndBackup=true;
assert.equal(record.callsOutsideWorker,0);
memo(phase,state);
console.log(JSON.stringify(record));
