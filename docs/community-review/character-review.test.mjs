import test from 'node:test';
import assert from 'node:assert/strict';
import {measure,decode,compareText,retained,replay} from './character-review.mjs';
import {readPractice,writePractice} from './character-history.mjs';
import {decision} from './compare-characters.mjs';

const scan=decision(null);
test('case 09 compares rival readings without choosing a new limit',()=>{
  assert.equal(scan.recorded,'NOT RUN');
  assert.equal(scan.examples,42);
  assert.equal(scan.trialAccepted,26);
  assert.equal(scan.releaseAuthorized,false);
  assert.equal(scan.communityAgreementEstablished,false);
  assert.equal(scan.actionByteLimitAdopted,false);
  assert.equal(scan.signingEnabled,false);
  const counts=Object.values(scan.disagreements).map(o=>[o.onlyScalarTrial.length,o.onlyAlternative.length]);
  assert.deepEqual(counts,[[16,0],[6,0],[0,8],[0,4]]);
  for(const n of [419,420,421]){
    const sample=scan.rows.filter(r=>r.name.endsWith('-'+n));
    assert.equal(sample.length,11);
    assert(sample.every(x=>x.provisional===(n<421)&&x.scalars===n));
  }
});
test('raw bytes, UTF-16 and graphemes can disagree with scalar counts',()=>{
  const sizes=s=>{const {bytes,units,scalars,clusters}=measure(s);return [bytes,units,scalars,clusters]};
  assert.deepEqual(sizes('🇯🇵'.repeat(420)),[3360,1680,840,420]);
  assert.deepEqual(sizes('ک'.repeat(420)),[840,420,420,420]);
  assert.deepEqual(sizes('烏'.repeat(420)),[1260,420,420,420]);
  assert.deepEqual(sizes('👩‍🔬'.repeat(420)),[4620,2100,1260,420]);
  assert.deepEqual(sizes('e'+'\u0301'.repeat(1000)),[2001,1001,1001,1]);
  assert.deepEqual(sizes('a\r\nb'),[4,4,4,3]);
  assert(measure(' ').provisional&&measure(' ').blankAfterTrim);
  assert(measure('z\0a').provisional&&measure('z\0a').containsControls);
  assert(!measure('').provisional);
});
test('equal appearance, automatic edits and byte order marks never authorize a substitution',()=>{
  for(const [a,b] of [['é','e\u0301'],['\ufeffa','a'],['\r\n','\n'],['x ','x'],
    ['🌙','🌙\ufe0f'],['\u2067مرحبا\u2069','مرحبا'],['https://example.invalid/full','https://a.invalid/x']]){
    const before=compareText(a,Buffer.from(a));
    assert(before.same&&!before.repeatReview&&!before.authorized);
    const change=compareText(a,Buffer.from(b));
    assert(!change.same&&change.repeatReview&&!change.authorized);
    assert.notEqual(change.before.sha256,change.after.sha256);
    assert.equal(change.normalizedEqual,a==='é');
  }
  assert.equal(decode(Buffer.from('efbbbf78','hex')),'\ufeffx');
  const nfd=compareText('é'.repeat(420),Buffer.from('e\u0301'.repeat(420)));
  assert(nfd.before.provisional&&!nfd.after.provisional&&nfd.normalizedEqual&&nfd.repeatReview);
});
test('refuse malformed input, including accidental replacement before encoding',()=>{
  for(const text of ['\ud800','x\udfff',null,1,{},'烏'.repeat(3000),'a'.repeat(8193)])assert.throws(()=>measure(text));
  for(const raw of ['80','c080','e08080','f4908080','eda080','f09080','efbbbfedbf80']){
    assert.throws(()=>compareText('�',Buffer.from(raw,'hex')));
  }
  assert.throws(()=>decode(new Uint8Array(8193)));
  assert.throws(()=>replay(()=>Buffer.from('{}')));
  assert.throws(()=>retained({cases:[]},{utf8Cases:[],textCases:[]}));
});

test('public demonstration, exact author and later recipient after transfer',()=>{
  const {restored,heldBack,events,previousControllerRefusals,bill,ending}=scan.demonstration;
  assert.equal(restored,24);
  assert.equal(events,96);
  assert.equal(previousControllerRefusals,24);
  assert.equal(heldBack.length,18);
  assert.deepEqual(heldBack.filter(x=>x.result==='EMPTY_TEXT').map(x=>x.name),['crlf-420','blank','empty']);
  assert.deepEqual(ending,{balance:'99200000000000000000000',stake:'1',epoch:1,nonce:2});
  for(const row of bill){
    assert.equal(row.recipientController,'device-heir');
    assert.equal(row.recipient,'mist');
    assert.equal(row.payer,'ash');
    assert.deepEqual(row.credits.map(x=>x.reason),['recipient','stake-pool']);
    assert.equal(row.allocation.reduce((s,r)=>s+BigInt(r.amount),BigInt(row.remainder)),BigInt(row.debited));
  }
  for(const message of ['é','e\u0301','a\r\nb','\ufeff烏','👩‍🔬','f\0g']){
    const {encoded,retained}=writePractice(message);
    const reply=readPractice(encoded,retained);
    assert.equal(reply.writer,'device-mist');
    assert.equal(reply.holder,'device-heir');
    assert.equal(reply.textSHA256,measure(message).sha256);
    const altered=writePractice(message+'!').encoded;
    assert.throws(()=>readPractice(altered,retained),/retained/);
    const broken=JSON.parse(encoded);
    broken.events.splice(1,1);
    assert.throws(()=>readPractice(JSON.stringify(broken),retained),/retained/);
  }
  assert.throws(()=>readPractice(writePractice('é').encoded,writePractice('e\u0301').retained),/retained/);
});
