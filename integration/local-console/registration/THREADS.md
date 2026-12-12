# Public conversations

This local portal uses ordinary public CAW posts for replies. The [pinned manifesto](../../../sources/primary/manifesto-pinned.md) proposes a 420-character limit and 5,000 CAW to publish. It leaves the reply format open. The reference below is a proposed frontend convention. Any sender can include one. It does not establish endorsement by the author of the earlier post.

## Signing and cost

The first line is a downwards arrow with a tip pointing right (U+21B3), one ASCII space, the original publication transaction hash (`0x` followed by 64 lowercase hexadecimal digits), and LF (U+000A). The rest is the reply, without normalization or trimming. The entire string goes into the ordinary signed publication. The 69-character reference leaves 351 Unicode scalar values under the [local contract's counting rule](StakedNamePosts.sol). Empty reply bodies are rejected by this composer.

On the combined local deployment a reply pays exactly one 5,000 test CAW publication fee to eligible other stakers. There is no separate reply charge. Local gas and any required approval still apply. A public reply reveals both the reference and text to anyone reading the chain. Private conversations use a separate path.

## Reading a thread

1. Verify the public feed against a single selected chain head.
2. Build the index from the full list before applying profile or following filters. Order publications by block height, then transaction index. Skip reCAWs.
3. Link a canonical reference only if the parent publication occurs strictly earlier in this list. For missing, later, malformed or equal-position references, display the signed body unchanged. A thread can start with an unresolved reference if the available history is partial.
4. Rebuild on a changed head. A removed or reordered parent can change the visible structure. Neither the index nor an old screenshot proves that a transaction remains canonical.

From the repository root, run `node integration/local-console/registration/test-threads.mjs` to check reply encoding, Unicode boundaries, nesting and changes of branch. The pure index consumes previously verified items. Its tests cover indexing only.
