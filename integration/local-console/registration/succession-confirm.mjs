// Shared by the browser and the relay. A confirmation is a recipient's statement,
// not a public decryption proof. Receipt validation is performed separately.
import {parcelText, verifyParcel, capacity} from './succession-protocol.mjs';
import {binding, digest, sameOwner} from './dm-protocol.mjs';
const {getAddress, id, keccak256, verifyMessage} = await import(import.meta.url.startsWith('file:') ? 'ethers' : '/ethers.mjs');

export function confirmationText(config, parcel) {
  const code = verifyParcel(config, parcel);
  const {before, to, vault} = parcel.invite;
  const count = parcel.entries.length;
  // The owner signed the canonical statement, not the relay's JSON field order.
  const signedPackage = id(JSON.stringify([parcelText(config, parcel), parcel.signature]));
  return [
    'CAW / Confirm readable inbox snapshot / v1',
    count ? 'I confirm this browser decrypted every message in the transferred snapshot.'
          : 'I confirm receipt of an empty inbox snapshot. There were no messages to decrypt.',
    'Local EVM 1337 / ' + config.genesis,
    'Username registry ' + getAddress(config.registry),
    'CAW vault ' + getAddress(config.actions.funded||config.actions.vault),
    'Username @' + before.name,
    'Previous owner ' + before.owner,
    'Previous epoch ' + before.epoch,
    'Recipient ' + to,
    'Recipient epoch ' + (BigInt(before.epoch) + 1n),
    'NFT transfer transaction ' + parcel.hash,
    'This browser key ' + keccak256(vault),
    'Snapshot messages ' + count,
    'Invitation ' + code,
    'Signed encrypted package ' + signedPackage,
    'This signature does not transfer an NFT, spend CAW or reveal message contents.'
  ].join('\n');
}

export function confirmationId(config, parcel) {
  return id(confirmationText(config, parcel));
}

export function verifyConfirmation(config, parcel, signature) {
  if (typeof signature !== 'string' || !/^0x[a-f0-9]{130}$/i.test(signature) ||
      verifyMessage(confirmationText(config, parcel), signature) !== parcel.invite.to)
    throw Error('The recipient confirmation could not be verified.');
  return true;
}

// The archive is newest first. Allow one additional full inbox of newer rows.
// A full 50-row page has a continuation even if it was last, so permit one
// final empty page. Never sign for a partial scan or allow unbounded prompts.
const scanLimit = 2 * capacity;
const pageSize = 50;
const pageLimit = Math.ceil(scanLimit / pageSize) + 1;

function requireSnapshot(ok) {
  if (!ok) throw Error('The inherited inbox changed or is incomplete. Confirmation stopped.');
}

// progress(verified, total, pageNumber) runs before each page request (1-based)
// and after each successful snapshot decryption. It receives counts only.
export async function checkSnapshot(view, parcel, readPage, withRecord, progress = () => {}) {
  const expected = confirmationId(view.config, parcel);
  const {before:source, to, vault} = parcel.invite;
  const target = {name:source.name, owner:to, epoch:String(BigInt(source.epoch) + 1n)};
  const ids = new Set(parcel.entries.map(entry => entry.id));
  const seen = new Set();
  const checkDevice = () => requireSnapshot(sameOwner(view.who, target) && view.reader.key === vault);
  let before, pageNumber = 0, scanned = 0;
  do {
    checkDevice();
    await view.check();
    if (++pageNumber > pageLimit) throw Error('Inbox scan limit reached. Confirmation stopped.');
    await progress(seen.size, ids.size, pageNumber);
    const page = await readPage({...view, before});
    checkDevice();
    requireSnapshot(sameOwner(page.who, target) && page.inheritance &&
      confirmationId(view.config, page.inheritance) === expected &&
      Array.isArray(page.messages) && page.messages.length <= pageSize);
    if (!ids.size) break;
    scanned += page.messages.length;
    if (scanned > scanLimit) throw Error('Inbox scan limit of ' + scanLimit + ' messages reached. Confirmation stopped.');
    let cursor = before ?? Number.MAX_SAFE_INTEGER;
    for (const item of page.messages) {
      requireSnapshot(Number.isSafeInteger(item.cursor) && item.cursor > 0 && item.cursor < cursor);
      cursor = item.cursor;
      // The page context is only a filter. withRecord reconstructs identity
      // from the chain, verifies the original signed packet, then decrypts it.
      const candidate = digest(binding(item.context, item.offer, item.other, item.seq, item.archive.anchor));
      if (!ids.has(candidate)) continue;
      requireSnapshot(!seen.has(candidate));
      await withRecord(view, item, ({id}) => {
        requireSnapshot(id === candidate && !seen.has(id));
        seen.add(id);
      });
      requireSnapshot(seen.has(candidate));
      await progress(seen.size, ids.size, pageNumber);
    }
    before = page.next;
    requireSnapshot(before === null || (page.messages.length === pageSize && before === cursor));
  } while (before !== null);
  await view.check();
  checkDevice();
  requireSnapshot(seen.size === ids.size && confirmationId(view.config, parcel) === expected);
  return seen.size;
}
