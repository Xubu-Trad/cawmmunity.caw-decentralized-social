import test from 'node:test';
import assert from 'node:assert/strict';
import {reader,inventory,validate,additions} from './language.mjs';

test('public reading copy has separate, anchored pairs, no service or external resources',()=>{
  const pairs=inventory();
  assert.equal(pairs.length,871);
  assert.equal(new Set(pairs.map(x=>x.pair)).size,871);
  const html=reader(pairs);
  assert.equal((html.match(/<article /g)||[]).length,pairs.length);
  assert.doesNotMatch(html,/<(script|form|iframe|img|object)\b|href="(?!#)|@import|url\(/i);
  assert.ok(html.includes('Both reviews pending'));
  assert.equal(reader(inventory()),html);
});
test('same meaning may require different placeholder order',()=>{
  validate('edition.title',['Compare the two readings','2 つの案を比較']);
  assert.throws(()=>validate('edition.title',['Compare the two readings','3 つの案を比較']));
  validate('balance.public',['Ethereum Sepolia · 11155111','Ethereum Sepolia・11155111']);
  assert.throws(()=>validate('balance.public',['Ethereum Mainnet · 1','Ethereum Mainnet・1']));
  validate('balance.clock',['{hour} and {minute}','{minute} と {hour}']);
  assert.throws(()=>additions('balance','{"x":"1","x":"2"}',1));
});
for(const [reason,key,pair] of [
  ['English fallback','check',['Verify','Verify']],
  ['omitted placeholder','clock',['{slot} at {count}','スロット {slot}']],
  ['duplicated placeholder','clock',['{slot}','スロット {slot} {slot}']],
  ['different network','chain',['Sepolia 11155111','テスト用 1']],
  ['invisible control','title',['Ledger','台帳\u202e']],
  ['unreviewed markup','title',['Ledger','<em>台帳</em>']],
  ['missing warning','without',['A missing match does not mean it is safe to resend.','安全です。']]
])test('stop for '+reason,()=>assert.throws(()=>validate('balance.'+key,pair)));
