import test from 'node:test';
import assert from 'node:assert/strict';
import {expanded} from './pages.mjs';
import {table,checkPair} from './review.mjs';
test('No review or rollout credit for draft language packs',()=>{
  const m=table();
  assert.equal(m.languages.length,29);
  assert.equal(m.languages.filter(l=>l.count===19 && l.missing===966).length,12);
  assert.equal(m.languages.filter(l=>l.count===985).length,4);
  assert.equal(m.languages.filter(l=>!l.count).length,13);
  assert.ok(m.languages.every(l=>l.humanReviewed===0 && l.approved===0 && l.liveThisRelease===0));
  assert.equal(m.languages.find(l=>l.id==='ar').dir,'rtl');
  assert.equal(m.languages.find(l=>l.id==='pt').locale,'pt-BR');
  assert.equal(m.languages.find(l=>l.id==='fa').dir,'rtl');
  assert.equal(m.languages.find(l=>l.id==='ja').priorityAvailable,91);
});
test('Changing language, site, worker, inventory, source, decision or scope invalidates a review',()=>{
  const m=table(),domain='cawmmunity.tech';
  const meta={edition:'Reading 7',revision:'a'.repeat(40),mode:'first',inventory:'b'.repeat(64),sites:[{domain,worker:'c'.repeat(64)}]};
  const form=(stage,keys)=>({edition:'Reading 7',locale:'ja',stage,domain,revision:meta.revision,mode:meta.mode,inventory:meta.inventory,
    worker:meta.sites[0].worker,catalog:m.languages.find(l=>l.id==='ja').fingerprint,reviewRef:'example-'+stage,
    choices:Object.fromEntries(keys.map(k=>[k,'ACCEPT']))});
  const one=form('native',Object.keys(expanded().en)),two=form('bilingual',m.priority);
  const check=info=>checkPair(one,info,meta,domain,'ja');
  assert.deepEqual(check(two),{matches:true,reviewerIdentityVerified:false,publicationApproved:false});
  for(const key of ['edition','locale','stage','domain','revision','mode','inventory','worker','catalog','reviewRef'])
    assert.throws(()=>check({...two,[key]:'-'}));
  assert.throws(()=>check({...two,reviewRef:one.reviewRef}));
  assert.throws(()=>check({...two,choices:{}}));
  assert.throws(()=>check({...two,choices:{...two.choices,'gate.phase':'UNREVIEWED'}}));
});
