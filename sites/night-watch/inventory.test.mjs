// Run with READING_PAIR pointing to a freshly built release.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read,readdirSync as names} from 'node:fs';
import {join} from 'node:path';
const base=process.env.READING_PAIR;
assert(base,'Set READING_PAIR to a fresh output directory');
const load=(...path)=>read(join(base,...path));
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=JSON.parse(load('release.json'));
const pair=load('preview','SHA256SUMS');
const rows=body=>body.toString().trimEnd().split('\n');
test('each public file belongs to the right site and the right pair',()=>{
  assert.equal(sha(pair),pack.inventory);
  assert.deepEqual(pack.sites.map(s=>s.domain).sort(),['cawmmunity.codes','cawmmunity.tech']);
  const union=new Set();
  for(const site of pack.sites){
    const domain=site.domain;
    const label='SHA256SUMS.'+domain;
    assert.equal(site.inventoryFile,label);
    const part=load('preview',label);
    assert.notEqual(site.inventory,pack.inventory);
    assert.equal(sha(part),site.inventory);
    const seen=[];
    let total=0;
    for(const row of rows(part)){
      const m=/^([a-f0-9]{64})  ([a-z.]+)\/([a-zA-Z0-9_.-]+)$/.exec(row);
      assert(m && m[2]===domain);
      const file=m[3];
      assert(!union.has(row));
      union.add(row);
      const bytes=load(domain,'public',file);
      assert.equal(sha(bytes),m[1]);
      assert.deepEqual(load('preview',domain,file),bytes);
      seen.push(file);
      total+=bytes.length;
    }
    assert.deepEqual(seen.sort(),names(join(base,domain,'public')).sort());
    assert.equal(site.assets,seen.length);
    assert.equal(site.bytes,total);
    assert.equal(site.worker,sha(load(domain,'dist/server/index.js')));
  }
  assert.deepEqual([...union].sort(),rows(pair));
});
test('Japanese draft distinguishes twelve checks, public testing, website and transfer',()=>{
  for(const {domain} of pack.sites){
    const s=load(domain,'public','i18n.js').toString();
    const from=s.indexOf('const messages = ')+17;
    const messages=JSON.parse(s.slice(from,s.indexOf('};',from)+1));
    const ja=messages.ja;
    assert.equal(Object.keys(messages).length,29);
    assert.match(ja['home.lead'],/ジャーナル/);
    assert.match(ja['home.status'],/公開準備は保留中/);
    assert.match(ja['home.statusDetail'],/一般公開テスト.*14.*12.*確認項目/);
    assert.ok(!ja['home.statusDetail'].includes('12項目の公開テスト'));
    assert.match(ja['globe.ledgerTitle'],/ユーザー名に紐づくアカウント/);
    for(const key of ['globe.earnedLine','globe.earningsDirect','globe.earningsStake'])assert.match(ja[key],/累計/);
    for(const [key,en] of Object.entries(messages.en)){
      const placeholders=t=>t.match(/\{[a-zA-Z0-9_]+\}/g)?.sort()||[];
      assert.equal(typeof ja[key],'string',key);
      assert.deepEqual(placeholders(en),placeholders(ja[key]),key);
    }
  }
});
