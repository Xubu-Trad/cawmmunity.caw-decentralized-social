// Maintain the reviewed input list independently of any file names supplied by a manifest.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../public/bounded-json.mjs';

const prefix = (dir,names) => names.trim().split(/\s+/).map(name=>dir+name);
const inputs = [
  ...prefix('release/sepolia/',`
    funded-build.mjs funded-build.json funded-inputs.mjs funded-rehearsal.mjs
    replay/execute.mjs replay/selection.mjs capture-mixed-post.mjs verify-mixed-post.mjs
    replay/account-change.mjs observer/deployment.mjs observer/state.mjs observer/headers.mjs observer/finality.mjs
    browser/package.json browser/package-lock.json browser/build.mjs browser/bytes.mjs browser/transaction.mjs
  `),
  ...prefix('public/', 'bounded-json.mjs website.css styles.css'),
  ...prefix('reference/', 'keccak256.mjs ethereum-block-receipts.mjs ethereum-execution-header.mjs ethereum-state-proof.mjs ethereum-block-transactions.mjs'),
  ...prefix('integration/local-console/', 'package.json local-rpc.mjs read-proof-file.mjs'),
  ...prefix('integration/local-console/registration/',`
    package.json lifecycle/FundedNames.sol lifecycle/FundedWallet.sol
    lifecycle/compile.mjs lifecycle/runtime.mjs lifecycle/reader.mjs lifecycle/seed.mjs
    lifecycle/test-funded.mjs lifecycle/test-many.mjs lifecycle/test-reader.mjs
    funded-actions.mjs runtime-actions.mjs runtime-authority.mjs payment-evidence.mjs
    disposable-runtime.json changes.mjs verified-funds.mjs single-post-proof.mjs
    mined-receipt.mjs social-reader.mjs wallet-server.mjs wallet.mjs wallet.html
    quantum/transfer-ui.mjs quantum/transfer.html exercise-caw-actions.mjs
    checkpoint-portal.mjs checkpoint-ui.mjs checkpoint.html following-watch.mjs following-watch.html
    operator-checkpoint.mjs complete-feed-logs.mjs discover-following.mjs locate-archived-post.mjs
    post-capsule.mjs post-checkpoint.mjs publication-ancestor.mjs recheck-feed.mjs verified-recaw.mjs
    verify-action-credits.mjs verify-post-capsule.mjs verify-runtime.mjs
    social.mjs threads.mjs direct.mjs direct-relay.mjs direct-protocol.mjs
    dm-archive.mjs dm-crypto.mjs dm-history.mjs dm-inbox.mjs dm-protocol.mjs dm-reads.mjs
    dm-recovery-format.mjs dm-recovery.mjs dm-store.mjs dm-vault.mjs
    succession.mjs succession-confirm.mjs succession-proof.mjs succession-protocol.mjs
    post-media.mjs post-media.store.mjs post-media.ui.mjs
    accent.mjs illustrations.mjs plates.mjs skywriting.mjs flight.mjs dream-icons.mjs dream.mjs
    boards.mjs board-routes.mjs boards.css dream.css following-watch.css funded.css
    live.css night.css panorama.css portal.css post-media.css social.css
    test-caw-runtime.mjs test-funded-actions.mjs test-funded-browser.py test-social-browser.py
    test_direct_flow.py test_dm_history.py test_dm_transfer.py test_social_entry.py
  `)
].sort();

const file = new URL('./funded-inputs.json',import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = path => sha(readFileSync(new URL('../../'+path,import.meta.url)));
const encode = object => JSON.stringify(object,null,2)+'\n';

export function verifyFundedInputs(expected) {
  const raw = readFileSync(file);
  assert.equal(sha(raw),expected,'Funded source manifest digest changed');
  const pins = parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(raw),65536);
  assert.deepEqual(Object.keys(pins),inputs,'Unexpected funded release inputs');
  for (const path of inputs) {
    assert.equal(hashFile(path),pins[path],'Funded SHA-256 mismatch for '+path);
  }
  return inputs.length;
}

// Maintainers only. No supplied path, network access, release decision or compiler repin.
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  assert.deepEqual(process.argv.slice(2),['--refresh'],'Usage: node release/sepolia/funded-inputs.mjs --refresh');
  const candidate = new URL('./candidate.json',import.meta.url);
  const plan = parseBoundedJson(readFileSync(candidate,'utf8'),16384);
  assert.equal(plan.status,'BLOCKED');
  assert.equal(plan.schema,'caw-sepolia-preparation/3');
  const raw = encode(Object.fromEntries(inputs.map(path=>[path,hashFile(path)])));
  plan.localOnly.fundedInputsSha256 = sha(raw);
  writeFileSync(file,raw);
  writeFileSync(candidate,encode(plan));
  console.log('Review the source changes and both JSON diffs before accepting',plan.localOnly.fundedInputsSha256);
}
