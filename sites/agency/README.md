# Open questions · a portable CAW reader

Open **Compare fee splits and open questions** under Fees in the public preview, or **Review all 14 open questions** under Manifesto & R2 in the developer preview. Either copy of `questions.html` also works by itself. Use your browser’s Back button to return. Nothing is deployed.

Choose a question, read the original passages and check the corresponding [trial entry](../../release/sepolia/continuity/decisions/README.md). The human review prompts are examples. All 14 decisions are open. The reader cannot vote, approve, sign or send anything.

* **F03 · 01–02** Compare the address named by the [manifesto](../../sources/primary/manifesto-pinned.md) with the trial destination. Choose a name length to see the proposed payment. The trial transfers tokens and leaves supply unchanged. The reader makes no claim that the destination can never spend them.
* **F04 · 05–06** Compare the full-direct reading of the prose with the appendix split at the same gross fee. Vary the number of separate, eligible actions. Ten likes move 4,000 tCAW between the two recipient groups depending on the reading. Ten reCAWs move 20,000. These are arithmetic examples. They ignore gas and do not predict individual staking rewards.
* **14** Compare the authority and participation passages, including the [recovered R2 text](../../sources/primary/r2-message.txt). Its authorship is unverified. Agreement needs independent community evidence.

## Reproduce offline

Use the [Lantern prerequisites](../lantern/README.md) with Node 24, Python 3, Playwright and its installed Chromium. From the repository root on Linux with LF line endings, run

~~~sh
set -eu
out=$(mktemp -d)
node sites/build.mjs
node sites/agency/build.mjs "$out/run"
node sites/agency/artwork.mjs
node sites/agency/artwork.mjs "$out/run/preview"
(cd "$out/run/preview" && sha256sum -c SHA256SUMS)
python3 -B sites/agency/test.py "$out/run" "$out"
~~~

The builder first creates a fresh Lantern preview and checks the three source digests. It adds one link to each copied index and the identical reader to each distribution. No source website files or artwork change. Each reader embeds its own original Moonlit Vale art, CAW mark, Cinzel font, licence, styles, script, line references and text excerpts. The question index and single-action examples remain usable without JavaScript.

The browser checks cover 390 and 1440 pixels on both sites, with additional 320 and 820 cases on the developer site. They verify navigation, monetary examples, original wording controls, document width, script errors and zero subrequests from the reader. A separate 320 case disables scripting. The script only switches questions and scales visible examples. The content policy disables connections and restricts script and style to their build-time hashes.

The reader uses URL fragments, which can remain in browser history. A host can observe the initial page request if someone serves it over HTTP. Local offline use requires no host. These checks establish neither a community decision nor public deployment readiness.

## Artwork count correction · 74-R01-F01

[ahdmesh reproduced 183 paths](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74#issuecomment-7686457096). The old baseline scanned the registration directory as well as its web-art subdirectory. The author's local registration directory contained 26 extra PNG originals outside the published Git trees. This accounts for the earlier 209. Use **183 paths and 67 distinct content hashes** for the shared comparison on #74 and #75. Each domain packages its own copies.

The count is 38 under `integration/local-console/registration/web-art`, 29 at the top of `sites` and 58 in each domain build. The checker reports top-level registration images separately. It hashes the sorted paths and bytes of the shared inventory and rejects any discrepancy. The baseline framing and pixel checks have their own counts. Do not add those to this inventory.
