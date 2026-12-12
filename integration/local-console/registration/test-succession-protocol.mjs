// Disposable signers only. Receipt and epoch transition checks live in test-succession-proof.mjs.
import assert from 'node:assert/strict';
import {Wallet, ZeroAddress, id, keccak256, verifyMessage} from 'ethers';
import {makeReader, sealMessage, wrapKey, readKey, openMessage} from './dm-crypto.mjs';
import {
  capacity, lifetime, invitationText, inviteCode, verifyInvitation, parcelText, verifyParcel
} from './succession-protocol.mjs';

const [owner, recipient, other] = Array.from({length:3}, () => Wallet.createRandom());
const [senderDevice, nextDevice, replacement] = await Promise.all([makeReader(), makeReader(), makeReader()]);
const config = {
  genesis:id('local'), registry:Wallet.createRandom().address, actions:{vault:Wallet.createRandom().address},
  history:{mode:'participants-v3'}
};
const before = {
  name:'nightfall', owner:owner.address, epoch:'9007199254740993', credit:'12345678901234567890123',
  anchor:id('review')
};
const now = Math.floor(Date.now()/1000);
// This fixture signs at the exact maximum. Keep its clock fixed until
// the explicit one-second and expiry boundary checks below.
const realNow = Date.now;
Date.now = () => now * 1000;
const review = {before, to:recipient.address, vault:nextDevice.key, expires:String(now + lifetime)};
async function receive(fields) {
  return {...fields, signature:await recipient.signMessage(invitationText(config, fields))};
}
async function release(invite, entries) {
  const signature = await owner.signMessage(parcelText(config, {invite, entries}));
  return {invite, entries, signature, hash:id('mined')};
}

const invite = await receive(review);
const funded={...config,actions:{...config.actions,funded:Wallet.createRandom().address}};
const details={...before,stake:'1234567890123456789',directEarned:'4321',stakingEarned:'998'};
const next={...review,before:details};
const fundedInvite={...next,signature:await recipient.signMessage(invitationText(funded,next))};
assert.ok(verifyInvitation(funded,fundedInvite));
assert.throws(()=>verifyInvitation(config,fundedInvite));
assert.throws(()=>verifyInvitation(funded,invite));
assert.throws(()=>verifyInvitation({...funded,actions:{...funded.actions,funded:other.address}},fundedInvite));
for(const field of ['credit','stake','directEarned','stakingEarned']){
  assert.throws(()=>verifyInvitation(funded,{...fundedInvite,before:{...details,[field]:'0'}}));
}
const invitation = invitationText(config, invite);
assert.equal(verifyMessage(invitation, invite.signature), recipient.address);
const code = id(JSON.stringify([invitation, invite.signature]));
assert.equal(inviteCode(config, invite), code);
assert.equal(verifyInvitation(config, invite), code);
for (const text of [
  config.genesis, config.registry, config.actions.vault, before.name, before.owner, before.epoch, before.credit,
  before.anchor, recipient.address, '9007199254740994', keccak256(nextDevice.key),
  new Date(Number(invite.expires)*1000).toISOString()
]) assert.ok(invitation.includes(text), 'Missing review field ' + text);
assert.ok(!invitation.includes(nextDevice.key));

const entries = [];
for (const body of ['one', 'two']) {
  const aad = JSON.stringify([before.name, body]);
  const {sealed, raw} = await sealMessage(senderDevice.key, aad, body);
  raw.fill(0);
  const source = await readKey(senderDevice.privateKey, aad, sealed.wrapped);
  const wrapped = await wrapKey(invite.vault, aad, source);
  source.fill(0);
  entries.push({id:id(aad), wrapped});
  const received = await readKey(nextDevice.privateKey, aad, wrapped);
  assert.equal(await openMessage(received, aad, sealed), body);
  received.fill(0);
  await assert.rejects(readKey(replacement.privateKey, aad, wrapped));
}
const parcel = await release(invite, entries);
const statement = parcelText(config, parcel);
assert.equal(verifyMessage(statement, parcel.signature), owner.address);
assert.equal(verifyParcel(config, parcel), code);
assert.ok(statement.includes(code));
assert.ok(statement.includes(keccak256(nextDevice.key)));
assert.ok(statement.includes(id(JSON.stringify(entries.map(e => [e.id, e.wrapped])))));
assert.ok(!statement.includes(entries[0].wrapped));
assert.notEqual(statement, invitation);

// Both signers must agree on the chain, contracts, username, its state, and the receiving device.
for (const patch of [
  {genesis:id('different')}, {registry:other.address}, {actions:{vault:other.address}}, {history:{mode:'legacy'}}
]) {
  const domain = {...config, ...patch};
  assert.throws(() => verifyInvitation(domain, invite));
  assert.throws(() => verifyParcel(domain, parcel));
}
for (const patch of [
  {to:other.address}, {signature:await owner.signMessage(invitation)}, {vault:replacement.key},
  {expires:String(now + 30)}, {extra:true},
  ...[{name:'nightfall2'}, {credit:'0'}, {epoch:'1'}, {anchor:id('changed')}, {owner:other.address}]
    .map(change => ({before:{...before, ...change}}))
]) {
  const altered = {...invite, ...patch};
  assert.throws(() => verifyInvitation(config, altered));
  assert.throws(() => verifyParcel(config, {...parcel, invite:altered}));
}
const changedDevice = await receive({...review, vault:replacement.key});
assert.notEqual(verifyInvitation(config, changedDevice), code);
assert.throws(() => verifyParcel(config, {...parcel, invite:changedDevice}));
assert.throws(() => verifyParcel(config, {...parcel, signature:invite.signature}));
assert.throws(() => verifyParcel(config, {...parcel, hash:'0x00'}));
const wrongSigner = await recipient.signMessage(statement);
assert.throws(() => verifyParcel(config, {...parcel, signature:wrongSigner}));

for (const patch of [
  {to:ZeroAddress}, {to:owner.address}, {vault:invite.vault.slice(0,-2)}, {expires:'0'},
  ...[{name:'bad\nname'}, {epoch:'0'}, {credit:'00'}, {credit:String(2n**256n)}, {owner:ZeroAddress}, {extra:1}]
    .map(change => ({before:{...before, ...change}}))
]) assert.throws(() => invitationText(config, {...review, ...patch}));

// Expiry gates new approvals, not historical verification of a delivered snapshot.
try {
  Date.now = () => (now - 1) * 1000;
  assert.throws(() => verifyInvitation(config, invite), /fresh/);
  Date.now = () => now * 1000;
  assert.equal(verifyInvitation(config, invite), code);
  Date.now = () => Number(invite.expires) * 1000 - 1;
  assert.equal(verifyInvitation(config, invite), code);
  Date.now = () => Number(invite.expires) * 1000;
  assert.throws(() => verifyInvitation(config, invite), /fresh/);
  assert.equal(verifyInvitation(config, invite, {fresh:false}), code);
  assert.equal(verifyParcel(config, parcel), code);
} finally {
  Date.now = realNow;
}

const [a, b] = entries;
for (const altered of [
  [], [a], [b,a], [{...a, id:id('other')}, b], [{...a, wrapped:b.wrapped}, b]
]) assert.throws(() => verifyParcel(config, {...parcel, entries:altered}));
for (const invalid of [
  [a, {...b, id:a.id}], [{...a, extra:true}], [{...a, id:'0x0'}], [{...a, wrapped:b.wrapped.slice(0,-2)}]
]) assert.throws(() => parcelText(config, {invite, entries:invalid}));
const full = Array.from({length:capacity}, (_, i) => ({id:id(String(i)), wrapped:a.wrapped}));
assert.equal(verifyParcel(config, await release(invite, full)), code);
assert.throws(() => parcelText(config, {invite, entries:[...full, b]}));
assert.equal(verifyParcel(config, await release(invite, [])), code);
console.log('Recipient invitation, owner release, device binding, expiry and bounded snapshot checks passed.');
