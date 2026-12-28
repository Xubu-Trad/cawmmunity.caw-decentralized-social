// node --test test-portal-messages.mjs · no package install or RPC required
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {displayUnits,messages,message,labelPortal,preferredLanguage,receiptWallets} from './portal-messages.mjs';
import {copy} from './payment-terms.mjs';
import {threadIndex} from './threads.mjs';
import {photoCard} from './post-media.ui.mjs';

const source = name => readFileSync(new URL('./'+name, import.meta.url), 'utf8');
const fields = text => [...text.matchAll(/\{([A-Za-z]+)\}/g)].map(x=>x[1]).sort();
const fixture = {wallet:['wallet.html','wallet.mjs'], social:['social.mjs','post-media.ui.mjs'],
  watch:['following-watch.html','following-watch.mjs']};

for (const [part, files] of Object.entries(fixture)) {
  test(part+' has matching, nonempty plain text with the same typed values', () => {
    const {en,ja}=messages[part];
    assert.deepEqual(Object.keys(ja).sort(),Object.keys(en).sort());
    for(const [key,english] of Object.entries(en)){
      assert.deepEqual(fields(english),fields(ja[key]),key);
      for(const locale of ['en','ja']){
        const raw=messages[part][locale][key];
        assert.ok(raw.trim(),key);
        assert.doesNotMatch(raw,/[<>\u202a-\u202e\u2066-\u2069]/u,key);
        const values=Object.fromEntries(fields(raw).map(k=>[k,'@x_$&_{name}_'+k]));
        assert.equal(message(part,locale,key,values),raw.replace(/\{([A-Za-z]+)\}/g,(_,k)=>values[k]));
        if(fields(raw).length)assert.throws(()=>message(part,locale,key),/Missing field/);
      }
    }
  });
  test(part+' resolves every static label in its templates without touching user text', () => {
    const js=files.map(source).join('\n');
    const entries=[...js.matchAll(/data-word(?:-label|-hint)?="([a-z][A-Za-z]*)"/g)];
    assert.ok(entries.length>0);
    for(const [,key] of entries)assert.equal(message(part,'ja',key),messages[part].ja[key]);
    for (const [,expr] of js.matchAll(/\b(?:say|html)\(([^)\n]*)/g)) {
      for (const [,key] of expr.matchAll(/'([a-zA-Z]+)'/g)) {
        assert.ok(messages[part].en[key],'Unresolved message: '+key);
      }
    }
    if(part==='social'){
      const nav=js.match(/const names=\{([^}]+)\}/)[1];
      for(const [,key] of nav.matchAll(/([a-z]+):'/g))assert.ok(message('social','ja',key));
    }
    const leaf={dataset:{word:entries[0][1]},childElementCount:0};
    const control={dataset:{wordHint:entries[0][1]},value:'$& 原文 <em>@first</em>'};
    const root={querySelectorAll:()=>[leaf,control]};
    labelPortal(root,part,'ja');
    assert.equal(leaf.translate,false);
    assert.equal(leaf.lang,'ja');
    assert.equal(leaf.textContent,control.placeholder);
    assert.equal(control.value,'$& 原文 <em>@first</em>');
    leaf.childElementCount=1;
    assert.throws(()=>labelPortal(root,part,'en'),/leaf/);
  });
}

test('unknown keys cannot inherit object methods and unknown locales use the English label',()=>{
  for(const key of ['constructor','__proto__','unknown.test']){
    assert.throws(()=>message('wallet','en',key));
    assert.throws(()=>message(key,'ja','main'));
  }
  assert.equal(message('wallet','fr','sink'),messages.wallet.en.sink);
});

test('only a supported saved choice can override a Japanese browser, even if storage is unavailable',()=>{
  const previous=Object.getOwnPropertyDescriptors(globalThis);
  try{
    const set=(key,value)=>Object.defineProperty(globalThis,key,{configurable:true,value});
    set('navigator',{language:'ja-JP'});
    set('localStorage',{getItem(){throw Error('denied');}});
    assert.equal(preferredLanguage(),'ja');
    set('localStorage',{getItem(){return 'en';}});
    assert.equal(preferredLanguage(),'en');
    set('localStorage',{getItem(){return 'constructor';}});
    assert.equal(preferredLanguage(),'ja');
    set('navigator',{language:'jargon'});
    assert.equal(preferredLanguage(),'en');
  } finally {
    for(const key of ['navigator','localStorage']){
      if(previous[key])Object.defineProperty(globalThis,key,previous[key]);
      else delete globalThis[key];
    }
  }
});

test('both server allowlists deliver the same data-only module',()=>{
  for(const [name,url] of [['wallet-server.mjs','/portal-messages.mjs'],['checkpoint-portal.mjs','/checkpoint/portal-messages.mjs']]){
    const row=source(name).split('\n').filter(s=>s.includes("'"+url+"'"));
    assert.equal(row.length,1);
    assert.match(row[0],/portal-messages\.mjs/);
    assert.match(row[0],/text\/javascript/);
  }
  assert.doesNotMatch(source('portal-messages.mjs'),/fetch\(|innerHTML|\.request\(|import\s+|setItem\(/);
});

test('brand and exact units, addresses, Japanese meaning and no hard-coded action prices',()=>{
  assert.match(source('wallet.html'), /<small translate="no">CAW<\/small>/);
  assert.match(source('wallet.html'), /<option value="recaw" translate="no">reCAW<\/option>/);
  assert.match(source('following-watch.html'), /<span translate="no">CAW<\/span>/);
  assert.match(source('social.mjs'), /<strong translate="no">CAW<\/strong>/);
  const n='1,234,567,890,123,456.000000000000000001';
  for(const language of ['en','ja']){
    const price=message('wallet',language,'priceAt',{amount:n,name:'newhunter',block:0});
    assert.ok(price.includes(n+' CAW') && price.includes('@newhunter'));
    const owner='0x'+'3'.repeat(40);
    assert.ok(message('wallet',language,'ownerAt',{owner,block:1,name:'newhunter'}).includes(owner));
  }
  assert.equal(copy.ja.like,'いいね');
  assert.equal(copy.ja.recaw,'reCAW');
  assert.match(copy.ja.gas,/ガス代/);
  assert.doesNotMatch(JSON.stringify(messages)+JSON.stringify(copy),/訴訟手数料|例えば|ガソリン|賭け金|2,000 CAW|6,000 CAW/);
});

test('a lost parent stays in the original text and a missing image never becomes user HTML',()=>{
  const missing='0x'+'a'.repeat(64);
  const body='↳ '+missing+'\n<em>kept</em>\n[image:sha256:'+'b'.repeat(64)+']';
  const entry=threadIndex([{height:3,index:0,post:{kind:'post',hash:'0x'+'c'.repeat(64),body}}]).threads[0][0];
  assert.equal(entry.parent,null);
  assert.equal(entry.text,body);
  const html=photoCard(body,t=>t.replaceAll('<','&lt;'),key=>message('social','ja',key));
  assert.ok(html.includes(missing) && html.includes('画像を読み込み中'));
  assert.doesNotMatch(html,/<em>|<img/);
});

test('sub-unit gaps, long balances and invalid display values are distinct',()=>{
  const step=10n**18n;
  assert.equal(displayUnits('0'),0n);
  assert.equal(displayUnits('0.0'),0n);
  assert.equal(displayUnits('42.000000000000000001'),42n*step+1n);
  assert.equal(displayUnits('4999.999999999999999999'),5000n*step-1n);
  assert.equal(displayUnits('9007199254740993.42'),9007199254740993420000000000000000n);
  const max=2n**256n-1n;
  const decimal=n=>String(n/step)+'.'+String(n%step).padStart(18,'0');
  assert.equal(displayUnits(decimal(max)),max);
  for(const bad of [null,0,1n,{},[],['5'],'01',' 4','+1','-1','3,999','1e5','3.','1.2.3',
    '2.0000000000000000001','1.<b>4</b>',decimal(max+1n)])assert.throws(()=>displayUnits(bad));
});

test('the receipt compares two known owner wallets without guessing from casing, an epoch or a missing value',()=>{
  const a='0x'+'aB'.repeat(20), b='0x'+'c'.repeat(40);
  assert.deepEqual(receiptWallets(a,b),{writer:a,holder:b,changed:true});
  assert.deepEqual(receiptWallets(a,a.toLowerCase()),{writer:a,holder:a.toLowerCase(),changed:false});
  for(const missing of [undefined,null,'',123,{},'0x'+'0'.repeat(40),a.slice(0,-1),a+'0','<b>fake</b>']){
    assert.deepEqual(receiptWallets(a,missing),{writer:a,holder:null,changed:false});
    assert.deepEqual(receiptWallets(missing,b),{writer:null,holder:b,changed:false});
  }
});
