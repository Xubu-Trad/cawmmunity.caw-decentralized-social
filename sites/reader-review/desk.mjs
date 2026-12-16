// A reviewer can open the generated file locally, without an account,
// hosting service or network permission. This is not a release gate.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {catalogs,hash,read,sha} from '../reading/catalog.mjs';
const [out,...extra]=process.argv.slice(2);
assert.ok(out&&extra.length===0,'Expected one new HTML path');
const raw=read('candidate.json');
const version=JSON.parse(raw);
const {base,register}=catalogs();
assert.equal(hash(register),version.catalogRegister);
assert.equal(version.release,'HOLD');
assert.equal(version.publicSigning,false);
const pinned=['home.status','home.lead','post.prompt','feed.notice','globe.privacy',
  'privacy.public','privacy.signin','privacy.identity','guide.rules','review.adjust',
  'home.kicker','guide.tag',
  ...['phase','off','explore','available','hosted',
    'guideNow','example','examples','readOnly','proofOnly',
    'locked','reason','walletOps','namesOps','fundOps',
    'socialOps','relayOps','hostedNote','testNote','accountView',
    'accountWhy','walletOwn','walletAsset','walletGas','nameOwn',
    'currentName','creditLine','stakeLine','rewardsLine','earnedLine',
    'earningsDirect','earningsStake','explains','unavailable','ledgerTitle'].map(id=>'globe.'+id),
  ...['who','what','keep','vary','undo'].map(id=>'globe.'+id+'Text'),
  ...Array.from({length:14},(_,i)=>'decision.q'+String(i+1).padStart(2,'0')+'-trial')];
assert.equal(new Set(pinned).size,66);
for(const id of pinned)assert.ok(Object.hasOwn(base.en,id),id);
const fingerprint=b=>createHash('sha256').update(b).digest('base64');
const readHere=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const data=JSON.stringify({pinned,base,names:register.filter(x=>x.count),candidate:sha(raw),
  inventory:version.ledger.companion.inventory}).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
const js="'use strict';\nconst pack="+data+';\n'+readHere('desk.js');
const css=readHere('desk.css');
assert.ok(!/<\/(?:style|script)/i.test(js+css));
const page=readHere('desk.html').replace('STYLEPIN',fingerprint(css)).replace('SCRIPTPIN',fingerprint(js))
  .replace('STYLESHEET',()=>css).replace('APPLICATION',()=>js);
writeFileSync(out,page,{flag:'wx'});
console.log(JSON.stringify({candidate:sha(raw),review:sha(page),installed:Object.keys(base),ids:Object.keys(base.en).length}));
