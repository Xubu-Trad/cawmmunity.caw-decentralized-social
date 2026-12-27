# First Light

Work in progress for the paired public websites, from [Night Gallery](../lanterns/README.md). The public release remains Reading 17.3. Nothing in this directory establishes independent recovery, opens a testnet, changes the protocol or moves CAW.

## What to check

* [Journal storage and reactions, #114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114). The proposed website limit is **16 MiB per profile**, measured in bytes of active attachment and description JSON across all posts and replies. That includes base64, metadata and encoding overhead. A portrait has its own smaller, replaceable slot. The existing per-request and posting-rate limits still apply. Profiles above the proposed limit retain their posts and can still publish text. Removing a post releases its media and clears its reactions. This bounds one profile, not the combined size of the database.
* The database tests use invented users and temporary, in-memory data. Try a pair of concurrent uploads with space for only one, a retry of the same request, a changed draft using the same ticket, and a reply to a removed parent. A profile cannot add a reaction to its own post. No historical posts or reactions are bulk edited.
* Photo revalidation is private. Each conditional request must find a live row before it can return 304. Removing a post must give 404 even with the old tag. Session and account responses remain uncached. A visitor can always retain a copy of public material.
* [First visit, #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107). Check signed-out and signed-in states, the explicit second click to sign in, no replay of an action after sign-in, and a visible path to the practice wallet. Retry guidance for the account picker is a suggestion. Only the identity provider can determine eligibility.
* The main reader carries English and board search terms. A non-English choice loads one pinned same-origin translation. A missing file or a later choice must not overwrite the current selection. The board guides and interface translations are drafts. The test covers interface strings, not automatic translation of people's posts.

## Reproduce

From a checkout with a recent Node.js supporting `node:sqlite`, run `node --test sites/common-room/first-light/languages.test.mjs`. It rebuilds the language input from versioned files, checks the earlier release digest, and exercises changes of choice and failed loads. The Journal suite requires a freshly built First Light public-site worker with `CAW_TECH` set to its local project directory. Never point the tests at a live database.

This branch contains source and test cases under review. A package must preserve the paired artwork, login context, application bindings and recovery notice. Local database, browser and package checks must run before any deployment. Website changes are separate from the [independent archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).
