import {encodeHeader} from './single-post-proof.mjs';

export function verifyPublicationBranch(rpc, recaw, original) {
  return checkPublicationAncestor(recaw, original, async hash => {
    const block = await rpc('eth_getBlockByHash', [hash, false]);
    if (block) encodeHeader(block);
    return block;
  });
}

// Walk only the branch containing the selected reCAW. The caller authenticates
// each returned header against its requested hash before its parent is used.
export async function checkPublicationAncestor(recaw, original, readVerifiedHeader) {
  const height = BigInt(recaw.blockNumber);
  const origin = BigInt(original.blockNumber);
  if (origin < 0n || origin >= height || height > 4095n) {
    throw Error('Original publication must precede the selected reCAW.');
  }
  let hash = recaw.blockHash;
  for (let n = height; n > origin; n--) {
    const block = await readVerifiedHeader(hash);
    if (!block || block.hash !== hash || BigInt(block.number) !== n) {
      throw Error('Incomplete reCAW ancestor chain.');
    }
    hash = block.parentHash;
  }
  if (hash !== original.blockHash) throw Error('Original publication belongs to a different branch.');
}
