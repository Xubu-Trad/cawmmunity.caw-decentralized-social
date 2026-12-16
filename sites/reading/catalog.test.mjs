import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {catalogs,validate,subset,hash,languages,read} from './catalog.mjs';
import {parseAmount,displayAmount} from './amounts.mjs';
import {data,once} from './runtime.mjs';
import {json} from '../access/check.mjs';

const {base,sourcePin,register,originalKeys}=catalogs();
test('source, entry points and planned languages are distinguished',()=>{
  assert.equal(sourcePin,'d6f3baf7296eaa1e74f2b1904f61de4a5cf57dec93508747a89c39c39d47e1d2');
  assert.equal(originalKeys.length,871);
  assert.ok(register.length>=29);
  for(const {id,missing,sha256,status,total,count,direction} of register){
    assert.equal(total,Object.keys(base.en).length);
    assert.equal(missing+count,total);
    assert.equal(direction,languages.find(r=>r[0]===id)[3]);
    if(!base[id]){
      assert.equal(status,'UNTRANSLATED');assert.equal(count,0);assert.equal(sha256,null);continue;
    }
    assert.equal(missing,0);assert.equal(hash(base[id]),sha256);
    for(const part of ['main','questions','ledger']){
      const entries=subset(base,part);
      assert.deepEqual(Object.keys(entries[id]).sort(),Object.keys(entries.en).sort());
    }
  }
  for(const id of ['en','es','fa','ja'])assert.ok(base[id]);
  assert.equal(register.find(r=>r.id==='fa').direction,'rtl');
});
test('hold and transfer wording stay distinct from the older drafts',()=>{
  assert.equal(base.ja['home.status'],'Sepoliaテストネット・公開準備は保留中');
  assert.match(base.ja['review.adjust'],/管理権/);
  assert.match(base.ja['review.amounts'],/固定されません/);
  for(const lang of Object.keys(base)){
    const v=base[lang];
    assert.match(v['review.adjust'],/\{number\}/);
    for(const k of ['who','what','keep','vary','undo']){
      assert.ok(v['globe.'+k] && v['globe.'+k+'Text']);
    }
  }
});
test('wrong omissions, placeholders, status, controls and duplicate keys stop a build',()=>{
  const update=entries=>validate('ja',base.en,{...base.ja,...entries});
  for (const value of ['Sepoliaテストネット・公開準備中','保留中','<i>','Word\u202E','Word\u2066','\u0000','e\u0301',' ','{unknown}']){
    assert.throws(()=>update({'home.status':value}));
  }
  for(const value of ['管理権 金額が変わることがあります','管理権 {number} {number} 金額が変わることがあります','{number}']){
    assert.throws(()=>update({'review.adjust':value}));
  }
  const other={...base.fa};delete other['globe.what'];
  assert.throws(()=>validate('fa',base.en,other));
  assert.throws(()=>validate('unlisted',base.en,base.en));
  assert.throws(()=>json(Buffer.from('{"a":1,"a":2}')));
  assert.throws(()=>once('x/x','x','y'));
  assert.equal(JSON.parse(data(['</script>']))[0],'</script>');
  assert.ok(!data(['</script>']).includes('<'));
});
test('numeric literals in Spanish and Persian match source digits',()=>{
  const runs=s=>s.normalize('NFKC').replace(/[۰-۹]/gu,d=>d.charCodeAt(0)-0x6f0)
    .replace(/[٠-٩]/gu,d=>d.charCodeAt(0)-0x660).match(/\d+/gu);
  for (const lang of ['es','fa'])for(const [k,en] of Object.entries(base.en)){
    assert.deepEqual(runs(base[lang][k]),runs(en),lang+'/'+k);
  }
});
test('canonical decimal round trip preserves uint256 and 18 decimals',()=>{
  for(const id of Object.keys(base)){
    for(const n of [0n,1n,5n,10n**18n-1n,5000n*10n**18n+1n,2n**150n,(2n**256n)-1n]){
      assert.equal(parseAmount(displayAmount(n,id,false),id),n);
    }
  }
  for(const [id,s] of [['fa','۱۲۳۴٫۵'],['fa','١٢٣٤٫٥'],['es','1234,5'],['ja','1234.5'],['en','1234.5']])
    assert.equal(parseAmount(s,id),12345n*10n**17n);
  for(const [id,s] of [['fa','۱۲۳٬۰۰۰'],['es','12.345'],['en','1,000'],['fa','١.٥'],['en','+1'],['en','0.'],['en','0e3'],['en','1.0000000000000000001'],['en','-2'],['ja','１月'],['en','1\u200e2'],['en','9'.repeat(60)]])
    assert.throws(()=>parseAmount(s,id));
  assert.throws(()=>displayAmount(1n<<256n,'en'));
  assert.throws(()=>displayAmount(0,'en'));
});
test('review is not publication permission',()=>{
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('catalog.mjs',import.meta.url)),'--production']);
  assert.equal(result.status,1);
  assert.match(String(result.stderr),/BLOCKED/);
  assert.ok(register.every(r=>r.publication==='HOLD'));
  assert.ok(!read('offline.js').includes('window.ethereum'));
});

test('rejected proofs explain the exclusive two-hour limit in every installed draft',()=>{
  const phrases={en:'less than two hours',es:'menos de dos horas',ja:'2時間未満',fa:'کمتر از دو ساعت'};
  for(const [lang,phrase] of Object.entries(phrases)){
    assert.ok(base[lang]['globe.offlineRejected'].includes(phrase),lang);
  }
  assert.ok(!base.ja['globe.offlineRejected'].includes('2時間以内'));
});
