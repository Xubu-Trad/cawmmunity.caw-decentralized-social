// Real wallet signatures. Page delivery and the browser's authenticated decryption callback are controlled fixtures.
import assert from 'node:assert/strict';
import {Wallet, id, keccak256} from 'ethers';
import {binding, digest} from './dm-protocol.mjs';
import {invitationText, parcelText, verifyParcel} from './succession-protocol.mjs';
import {confirmationText, confirmationId, verifyConfirmation, checkSnapshot} from './succession-confirm.mjs';

const [sender, recipient, peer] = Array.from({length:3}, () => Wallet.createRandom());
const config = {
  genesis:id('local'), registry:Wallet.createRandom().address, actions:{vault:Wallet.createRandom().address},
  history:{mode:'participants-v3'}
};
const before = {name:'nightfall', owner:sender.address, epoch:'9007199254740993', credit:'123', anchor:id('review')};
const who = {name:before.name, owner:recipient.address, epoch:'9007199254740994'};
const device = '0x' + 'ab'.repeat(422), alternate = '0x' + 'cd'.repeat(422);
const context = {history:config.history.mode, registry:config.registry, genesis:config.genesis,
  self:before, peer:{name:'moon', owner:peer.address, epoch:'1'}};
const offer = {vault:alternate, expires:1700000000000, signer:'signer', key:'public', signature:'sender'};
const other = {...offer, signature:'peer'};
const row = cursor => ({cursor, context, offer, other, seq:1, archive:{anchor:id('block ' + cursor)}});
const recordId = item => digest(binding(item.context, item.offer, item.other, item.seq, item.archive.anchor));
const entry = cursor => ({id:recordId(row(cursor)), wrapped:'0x'+'12'.repeat(384)});

async function handoff(entries, vault = device) {
  // Retain a historical invitation. Confirmation must not require a fresh transfer.
  const invite = {before, to:recipient.address, vault, expires:'1700000000'};
  invite.signature = await recipient.signMessage(invitationText(config, invite));
  const signature = await sender.signMessage(parcelText(config, {invite, entries}));
  return {invite, entries, signature, hash:id('transaction')};
}

const parcel = await handoff([entry(51), entry(1)]);
const code = verifyParcel(config, parcel);
const text = confirmationText(config, parcel);
const signature = await recipient.signMessage(text);
const packageId = id(JSON.stringify([parcelText(config, parcel), parcel.signature]));
assert.equal(confirmationId(config, parcel), id(text));
assert.equal(verifyConfirmation(config, parcel, signature), true);
for (const field of [config.genesis, config.registry, config.actions.vault, before.name, before.owner,
  before.epoch, who.epoch, recipient.address, parcel.hash, keccak256(device), code, packageId, 'Snapshot messages 2'])
  assert.ok(text.includes(field), 'Missing signed field ' + field);
assert.ok(!text.includes(device) && !text.includes(parcel.entries[0].wrapped));
const reorder = {...parcel, entries:parcel.entries.map(({id, wrapped}) => ({wrapped, id}))};
assert.equal(confirmationId(config, reorder), id(text));
for (const wrong of [await sender.signMessage(text), parcel.invite.signature, parcel.signature, null, '0x00'])
  assert.throws(() => verifyConfirmation(config, parcel, wrong));
for (const patch of [{genesis:id('wrong')}, {registry:peer.address}, {actions:{vault:peer.address}}])
  assert.throws(() => verifyConfirmation({...config, ...patch}, parcel, signature));
const replacement = await handoff(parcel.entries, alternate);
const changed = await handoff([entry(51), {...entry(1), wrapped:'0x'+'34'.repeat(384)}]);
const swapped = await handoff([...parcel.entries].reverse());
for (const alternative of [replacement, changed, swapped, {...parcel, hash:id('other transfer')}]) {
  assert.notEqual(confirmationId(config, alternative), id(text));
  assert.throws(() => verifyConfirmation(config, alternative, signature));
}
assert.throws(() => confirmationText(config, {...parcel, entries:[entry(1)]}));
assert.throws(() => confirmationText(config, {...parcel, signature}));
const empty = await handoff([]);
assert.match(confirmationText(config, empty), /empty inbox snapshot/);
assert.throws(() => verifyConfirmation(config, empty, signature));

function fixture(length = 51, transfer = parcel) {
  const pages = [];
  for (let end = length; end >= 0; end -= 50) {
    const messages = Array.from({length:Math.min(end, 50)}, (_, i) => row(end - i));
    pages.push({who:{...who}, messages, inheritance:structuredClone(transfer), next:end >= 50 ? end - 49 : null});
  }
  const view = {config, who:{...who}, reader:{key:device}, anchors:new Map(), check:async () => {}};
  const visits = [], progress = [], requests = [];
  const fixture = {view, pages, visits, progress, requests,
    async readPage({before}) {
      requests.push(before);
      return pages[requests.length - 1];
    },
    async withRecord(_view, item, visit) {
      visits.push(item.cursor);
      return visit({id:recordId(item), message:'never expose this message', raw:new Uint8Array(32)});
    },
    scan() {
      return checkSnapshot(view, transfer, fixture.readPage, fixture.withRecord, (...args) => progress.push(args));
    }
  };
  return fixture;
}
const ok = fixture();
assert.equal(await ok.scan(), 2);
assert.deepEqual(ok.requests, [undefined, 2]);
assert.deepEqual(ok.visits, [51, 1]); // Newer or unrelated rows are never decrypted.
assert.deepEqual(ok.progress, [[0,2,1], [1,2,1], [1,2,2], [2,2,2]]);
const none = fixture(52, empty);
assert.equal(await none.scan(), 0);
assert.deepEqual(none.requests, [undefined]);
assert.deepEqual(none.visits, []);

for (const mutate of [
  s => s.view.who.owner = peer.address,
  s => s.view.who.epoch = before.epoch,
  s => s.view.who.name = 'renamed',
  s => s.view.reader.key = alternate,
  s => s.pages[1].who.owner = sender.address,
  s => delete s.pages[1].inheritance,
  s => s.pages[1].inheritance.hash = id('different'),
  s => s.pages[1].inheritance = changed,
  s => s.pages[1].messages = [],
  s => s.pages[1].messages[0].archive.anchor = id('different'),
  s => s.pages[0].next = null,
  s => s.pages[0].next = 1,
  s => s.pages[1].messages[0].cursor = 2,
  s => s.withRecord = async () => null,
  s => s.withRecord = async (_view, item) => recordId(item),
  s => s.withRecord = async (_view, _item, visit) => visit({id:id('wrong')}),
  s => s.withRecord = async () => { throw Error('Unable to decrypt'); }
]) {
  const s = fixture();
  mutate(s);
  await assert.rejects(s.scan(), /incomplete|decrypt/, String(mutate));
}
// Detect a duplicate even if all expected IDs were present on the first page.
const duplicate = fixture();
duplicate.pages[0].messages[1] = {...row(1), cursor:50};
await assert.rejects(duplicate.scan(), /incomplete/);
const locked = fixture();
locked.view.check = async () => { if (locked.requests.length === 2) throw Error('Locked'); };
await assert.rejects(locked.scan(), /Locked/);
const full = fixture(500);
assert.equal(await full.scan(), 2);
assert.equal(full.requests.length, 11); // Last page empty.
const excessive = fixture(501);
await assert.rejects(excessive.scan(), /scan limit/);
assert.equal(excessive.requests.length, 11);
console.log('Signed recipient confirmation, full snapshot scan, decryption and pagination checks passed.');
