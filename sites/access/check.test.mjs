import {sampleReading} from './samples.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {check,changed,inventory,json,requireReview,validate} from './check.mjs';
import {format,selectLanguage} from './locale.mjs';
import {messages as walletText,operations} from './wallet/labels.mjs';
import {questions} from '../agency/questions.mjs';

const {messages,errors}=check();
const {en,ja}=messages;
const mutate=(key,replace)=>({...ja,[key]:replace(ja[key])});

test('the real pair inventory is current and the release path stays blocked',()=>{
  requireReview(messages);
  const saved=json(readFileSync(new URL('./messages/review.json',import.meta.url)));
  assert.deepEqual(saved,inventory(messages));
  const child=spawnSync(process.execPath,[fileURLToPath(new URL('./check.mjs',import.meta.url)),'--production']);
  assert.equal(child.status,1);
  assert.match(child.stderr.toString(),/BLOCKED. Fluent review/);
  assert.equal(Object.keys(en).filter(s=>s.startsWith('term.')).length,26);
  assert.ok(Object.keys(errors).length>10);
});
test('trusted, known language choice only',()=>{
  for(const user of [null,'ja-JP','../ja','JA','constructor','__proto__','ja '])
    assert.equal(selectLanguage(user,messages),'en');
  assert.equal(selectLanguage('ja',messages),'ja');
});
test('literal values and strict placeholder shape',()=>{
  assert.equal(format('{name}',{name:'$& <b> {name} 漢字'}),'$& <b> {name} 漢字');
  for (const args of [{},{name:1.01},{name:9007199254740992},{name:undefined},{name:false},{name:'sample',other:'x'},Object.create({name:'x'})])
    assert.throws(()=>format('{name}',args));
  assert.throws(()=>format('{constructor}'));
});
for(const [id,bytes] of [
  ['duplicate',Buffer.from('{\n  "key": 1,\n  "key": 2\n}\n')],
  ['invalid UTF-8',Buffer.from([0xc0,0x80])],
  ['BOM',Buffer.from('\uFEFF{}\n')]
])test('reject '+id,()=>assert.throws(()=>json(bytes)));
test('no missing, stale or extra keys',()=>{
  const short={...ja};
  delete short['nav.main'];
  assert.throws(()=>validate(en,short));
  assert.throws(()=>validate(en,{...ja,'unknown.label':'不明'}));
  assert.throws(()=>validate(en,{...ja,'nav.main':en['nav.main']}));
});
for(const invalid of ['<a>','\ud800','\u2068','\u202E','\0','\uFFFD','か\u3099','{user','{0}'])
  test('reject damaged or ambiguous text '+JSON.stringify(invalid),()=>{
    assert.throws(()=>validate(en,mutate('home.lead',text=>text+invalid)));
  });
test('reject added, missing, repeated or renamed values',()=>{
  for(const wrong of ['','{amount}{amount}','{price}','{amount}{other}'])
    assert.throws(()=>validate(en,mutate('review.deposit',text=>text.replace('{amount}',wrong))));
});
for(const [key,fragment] of [
  ['post.warning','ではありません'],['privacy.identity','保証されません'],
  ['privacy.limits','消せません'],['profile.loss','消えません'],['guide.limit','とは限りません'],
  ['review.amounts','固定されません'],['review.history','加えません'],['review.available','未精算'],
  ['review.payer','許可しません'],['wallet.confirmed','確認していません'],['wallet.lost','再送せず'],
  ['decision.q11-trial','対象外'],['decision.caution','確認できていません']
])test('flag weakened Japanese safeguard '+key,()=>{
  assert.ok(ja[key].includes(fragment));
  assert.throws(()=>validate(en,mutate(key,s=>s.replace(fragment,'です'))),/Warning/);
});
test('pair, context and upstream behavior changes require review',()=>{
  const before=inventory(messages);
  const key='home.lead';
  const changedEn={en:{...en,[key]:en[key]+' More.'},ja};
  assert.deepEqual(changed(before,inventory(changedEn)),[key]);
  assert.deepEqual(changed(before,inventory({en,ja:mutate(key,s=>s+'追加。')})),[key]);
  assert.throws(()=>requireReview(changedEn),/Review changed/);
  for(const source of ['../flock-api.mjs','../../release/sepolia/browser/transfer/assets.mjs','wallet/ui.mjs']){
    const after=structuredClone(before);
    after.sources[source]='changed';
    assert.deepEqual(changed(before,after),[source]);
  }
});
test('all 14 readings and prompts remain aligned to the reviewed English text',()=>{
  assert.equal(questions.length,14);
  for(const [i,fields] of questions.entries()){
    const key='decision.q'+String(i+1).padStart(2,'0')+'-';
    assert.deepEqual(['title','trial','prompt'].map(k=>en[key+k]),fields.slice(0,3));
  }
  for(const value of ['5,000','24,000','6,000','420','64']){
    const keys=Object.keys(en).filter(k=>k.startsWith('decision.')&&en[k].includes(value));
    assert.ok(keys.length>0);
    for(const key of keys)assert.ok(ja[key].includes(value),key);
  }
});

const decoder=walletText(en);
const address='0x'+'a1'.repeat(20);
const body=JSON.stringify('123 tCAW @{author} #CAW <u>月</u> "\n" $&');
const exact='123456789123456789.000000000000000001';
test('amounts, raw text, accounts, signatures and posted strings stay literal',()=>{
  assert.equal(operations.length,12);
  for(const line of [
    'Public post '+body,exact+' tCAW from stake into available credit',
    'The username NFT goes to '+address,
    'Post 0x'+'12'.repeat(32),'Payment to @nightjar · '+address,
    'Valid from 100 through 700 (Unix seconds)',
    'You pay gas · up to 0.000000000000000001 Sepolia ETH at this quote'
  ]){
    const {id,args}=decoder.identify(line);
    assert.equal(format(en[id],args),line);
    for(const argument of Object.values(args))assert.ok(format(ja[id],args).includes(argument));
  }
  for(const invalid of ['Public post not quoted','Public post "ok" extra','Token '+address+'x','Wallet nonce 3.14',
    'Spend 0.00000000000000000001 tCAW from available credit.','Spend 10,000 tCAW from available credit.'])
    assert.throws(()=>decoder.identify(invalid));
});
test('a changed or partial transfer disclosure cannot be presented as complete',()=>{
  const parts=[
    'move · @nightjar','Moving with the name · 50000 tCAW','Available · 49900 tCAW (includes 5000 tCAW unsettled)',
    'Staked · 100 tCAW','Lifetime earnings · 0 tCAW direct and 5000 tCAW staking. Already accounted for.',
    'Personal wallet assets stay with you.',
    'Local block 24 · Amounts may change before inclusion. Your signature transfers the whole name.',
    'Ownership epoch 1','Transfer the NFT, available credit, stake and earnings to '+address,
    'You lose control of this username.','Sepolia 11155111 · funded wallet '+address,
    'Wallet nonce 3','Valid from 120 through 720 (Unix seconds)',
    'The submitter pays network gas. No relay fee is authorized.','Expires 1970-01-01 00:12:00 UTC'
  ];
  assert.equal(decoder.lines(parts,'move').items.length,14);
  for (const k of parts.keys()){
    assert.throws(()=>decoder.lines(parts.toSpliced(k,1),'move'));
    assert.throws(()=>decoder.lines(parts.toSpliced(k,1,parts[k]+' changed'),'move'));
  }
  assert.throws(()=>decoder.lines(parts,'withdraw'));
  assert.throws(()=>decoder.lines(parts.toReversed(),'move'));
});

test('parallel readings require the exact bundled example, with no signed records',()=>{
  const seed={id:'seed-signal',author:'signal',text:'A post can be inspected without pretending that its claim is true. Read the words. Check the record.'};
  assert.ok(sampleReading(seed).includes('検証'));
  for (const override of [{id:'other'},{author:'other'},{text:seed.text+' '},{hash:''},{payouts:[2000]}])
    assert.equal(sampleReading({...seed,...override}),null);
  assert.equal(sampleReading(null),null);
});
