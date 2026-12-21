// Only code, never archives, results or command-line inputs.
import {fileURLToPath} from 'node:url';
export const readerFiles=[
    '../../../../../public/bounded-json.mjs','../../../../../reference/ethereum-state-proof.mjs',
    '../../../../../reference/keccak256.mjs','../../../observer/headers.mjs',
    '../../../observer/transport.mjs','../../fragments/store.mjs','../state/pieces.mjs',
    '../state/read.mjs','../state/state.mjs','../state/trie.mjs','acquire.mjs','activity.mjs',
    'custody-paths.mjs','../state/plan.mjs','../state/account.mjs','../state/trial-rpc.mjs',
    'custody-round.mjs','custody.mjs','fingerprint.mjs','individual.mjs','ledger.mjs',
    'private-files.mjs','receipts.mjs','recover.mjs','repair.mjs','retain.mjs','rewards.mjs',
    'storage.mjs','verify.mjs',
    'custody-intake.mjs','custody-reference.mjs','custody-inventory.mjs','custody-holder.mjs','custody-visit.mjs','custody-dual.mjs',
].map(k=>fileURLToPath(new URL(k,import.meta.url)));
