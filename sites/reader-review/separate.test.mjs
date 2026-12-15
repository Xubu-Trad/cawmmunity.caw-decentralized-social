import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {sha} from '../reading/host.mjs';
import {stageLanguageLinks,candidate} from './separate.mjs';

const handler=`(()=>{
    const original = link.href;
    url.hash = '~' + window.cawLanguage.language + '/' + url.hash.slice(1);
    link.href = url.href;
})()`;
function result(origin,destination,lang='ja',js=stageLanguageLinks(handler)){
  // Only the fixed synthetic handler above is run, with no file or host access.
  const url=new URL(destination,origin);
  const link={href:url.href};
  runInNewContext(js,{location:new URL(origin),link,url,window:{cawLanguage:{language:lang}}},{timeout:1000});
  return new URL(link.href);
}
const sites=['https://cawmmunity.tech','https://cawmmunity.codes'];

test('apply only to the frozen website candidate',()=>{
  const raw=readFileSync(new URL('../reading/candidate.json',import.meta.url));
  assert.equal(sha(raw),candidate);
  const c=JSON.parse(raw);
  assert.equal(c.publicSigning,false);
  assert.equal(c.deploy,false);
  assert.equal(c.release,'HOLD');
});

test('reconcile a missing, repeated or previously changed handler',()=>{
  for(const source of ['unknown', handler+handler, stageLanguageLinks(handler)]){
    assert.throws(()=>stageLanguageLinks(source));
  }
});

test('the old control really rewrites the fragment on a paired build',()=>{
  assert.equal(result(sites[1],sites[0]+'/#journal','fa',handler).hash,'#~fa/journal');
});

for(const [i,origin] of sites.entries()){
  const other=sites[1-i],peer=i?'tech':'codes';
  test(origin+' preserves legacy routes and excludes locale query parameters',()=>{
    for(const lang of ['en','es','ja','fa']){
      for(const route of ['top','boards','journal','journal/general','explore','privacy','account-proof','welcome','']){
        for(const target of [other+'/', '/'+peer,'/'+peer+'.html']){
          const ref=target+'?theme=vale'+(route?'#'+route:'');
          assert.equal(result(origin,ref,lang).href,new URL(ref,origin).href);
        }
      }
    }
  });
  test(origin+' still hands off to a decision on the same origin',()=>{
    assert.equal(result(origin,'decisions.html#q10','es').hash,'#~es/q10');
  });
}

test('a two-page local mirror still carries the selected language',()=>{
  assert.equal(result('http://127.0.0.1:4567','codes.html#account-proof','fa').hash,'#~fa/account-proof');
  assert.equal(result('https://mirror.invalid','tech.html#boards','ja').hash,'#~ja/boards');
});
