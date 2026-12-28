// Local only. No site accounts, sign-in endpoints or network requests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {setup,profile,post} from './journal-lab.mjs';
import {phrasebook} from './visit.mjs';
const sum=s=>createHash('sha256').update(s).digest('hex');
const path='/api/flock?presence=1';
const header='X-CAW-Recheck';
const echo='X-CAW-Rechecked';

test('Japanese in English works without a detector, model, post ID or network',()=>{
  const en=phrasebook();
  for(const [source,expected] of [
    ['ログインについて','About signing in'],
    ['ログアウトされました。再ログインしました。','I was signed out. I signed in again.'],
    ['ログイン後、エラー番号が表示されます。','After I sign in, I see an error number.'],
    ['私はYubiKeyを使用しているので、何度もログインするのは大変です。','I use a YubiKey, so repeated sign-ins are a pain.'],
    ['皆さんも同じですか？','Is everyone else having the same experience?'],
    ['テスト投稿🌲','Test post🌲'],
    ['投稿できません！','I can’t post!'],
    ['私はログインできませんでした。','I couldn’t sign in.'],
    ['ロク\u3099イン','Sign in']
  ])assert.equal(en(source),expected);
});
test('do not translate fragments, guesses, markup, mentions or unknown negations',()=>{
  const en=phrasebook();
  for(const source of ['','SQL','テスト投稿ではない','こんにちは。まだだめです。','投稿できませんか',
    '<b>ログイン</b>', 'ログイン @profile','返信できません https://example.invalid','再ログインしませんでした'])
    assert.equal(en(source),null);
});

test('reload compares the same provider using a different answer on every private read',async t=>{
  const {a,b,call,get}=await setup(t);
  const count=()=>get('SELECT count(*) n FROM hunters').n;
  const before=count();
  const salt=a.ctx.split('.')[0],check=sum('CAW.Journal.reload.1/'+a.ctx);
  const answers=new Set();
  for(const who of [a,b,a]){
    const tag=randomUUID();
    const r=await call({name:who.name},null,path,{[header]:salt,'X-CAW-Request':tag});
    assert.equal(r.status,200);
    assert.match(r.headers.get('Cache-Control'),/private, no-store/);
    assert.equal(r.headers.get('CDN-Cache-Control'),'no-store');
    assert.match(r.headers.get('Vary'),/X-CAW-Recheck/);
    assert.equal(r.headers.get('X-CAW-Request'),tag);
    const answer=r.headers.get(echo);
    assert.match(answer,/^[a-f0-9]{64}$/);
    assert.notEqual(answer,check);
    assert.notEqual(answer,r.headers.get('X-CAW-Context'));
    assert.equal(answers.has(answer),false);
    answers.add(answer);
    assert.equal(answer===sum('CAW.Journal.answer.1/'+tag+'/'+check),who===a);
    assert.notEqual(r.headers.get('X-CAW-Context').slice(0,36),salt);
    assert.deepEqual(await r.json(),{signedIn:true,viewer:who.id});
  }
  assert.equal(count(),before);
});
test('two authenticated first visits with no profiles cannot share a reload even with the same viewer number',async t=>{
  const {call}=await setup(t);
  const first={name:'new-reader'},other={name:'new-writer'};
  const opened=await call(first,null,path);
  assert.deepEqual(await opened.json(),{signedIn:true,viewer:0});
  const ctx=opened.headers.get('X-CAW-Context');
  const check=sum('CAW.Journal.reload.1/'+ctx);
  for(const viewer of [other,first]){
    const r=await call(viewer,null,path,{[header]:ctx.slice(0,36)});
    assert.deepEqual(await r.json(),{signedIn:true,viewer:0});
    assert.equal(r.headers.get(echo)===sum('CAW.Journal.answer.1/'+r.headers.get('X-CAW-Request')+'/'+check),viewer===first);
  }
});

test('the browser hint grants nothing on its own, including to an expired session',async t=>{
  const {a,call,get}=await setup(t);
  const salt=a.ctx.slice(0,36),check=sum('CAW.Journal.reload.1/'+a.ctx);
  const prior=get('SELECT count(*) n FROM notes').n;
  const opening={name:a.name};
  const extra={[header]:salt};
  for(const [who,data,url,h,status] of [
    [null,null,path,extra,409],
    [opening,null,path,{'oai-authenticated-user-id':null},401],
    [opening,null,path,{'X-CAW-Page':null},409],
    [opening,null,path,{'X-CAW-Request':null},409],
    [opening,null,path,{'Sec-Fetch-Site':'cross-site'},409],
    [opening,null,path,{'X-CAW-View':'public'},409],
    [opening,null,path,{[header]:check},409],
    [opening,null,path,{[header]:''},409],
    [opening,null,path,{[header]:salt+salt},409],
    [opening,null,path,{'X-CAW-Context':a.ctx},409],
    [opening,null,'/api/flock?presence=1&mine',{},409],
    [opening,null,'/api/flock',{},409],
    [a,null,path,{},409],
    [a,profile('longer'),path,{},409],
    [a,post('never saved'),'/api/flock',{},409],
    [opening,post('also not saved'),path,{},409],
    [a,post('comparison is not a context'),'/api/flock',{[header]:null,'X-CAW-Context':salt+'.'+check},409]
  ]){
    const r=await call(who,data,url,{...extra,...h});
    assert.equal(r.status,status);
    assert.equal(r.headers.get(echo),null);
    assert.doesNotMatch(await r.text(),/viewer|invented-|principal|signedIn|pine|moss/);
  }
  assert.equal(get('SELECT count(*) n FROM notes').n,prior);
  assert.equal(get('SELECT name FROM hunters WHERE id=?',a.id).name,a.name);
  const plain=await call(opening,null,path);
  assert.equal(plain.status,200);
  assert.equal(plain.headers.get(echo),null);
});
