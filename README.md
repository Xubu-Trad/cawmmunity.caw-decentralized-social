# cawmmunity.caw — decentralized social

[![A moonlit workshop above a garden of white flowers](docs/landscapes/vale0.webp)](https://cawmmunity.tech/?theme=vale)

[Public Journal](https://cawmmunity.tech/#journal) · [Hunter’s Boards](https://cawmmunity.tech/#boards) · [Developer guide](https://cawmmunity.codes/) · [Funded account rehearsal](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/release/sepolia/funded-rehearsal.md)

<!-- STABLE_MISSION_START: change only by explicit reviewed request -->
## Our mission

community.CAW exists to help turn the CAW manifesto into social software that its community can understand, verify, operate and carry forward without depending on any indispensable developer, company or website.

The aim is user-owned identity, accountable handling of assets, independently recoverable history and a choice of interfaces. A builder should earn confidence through inspectable work, not acquire permanent control because they wrote or deployed it. That standard applies equally to Xubu and every contributor.

We build in public, preserve evidence, welcome independent review and make unresolved decisions visible. We will not present a working screen, a passing test or a deployment as proof that the whole protocol is complete. Release requires demonstrated behavior, peer review and an open agreement process.

### What is the manifesto?

The [CAW manifesto](https://github.com/cawdevelopment/manifesto/blob/main/README.md) is a proposed specification for a decentralized social clearing house. In everyday terms, it describes a social network whose account identity and associated assets belong to the holder of a username NFT, with public messages, CAW-based social actions, private messaging and permanent, trustless records.

It distinguishes the shared protocol from the websites and apps people use to access it. Different interfaces may make different presentation and moderation choices; one interface should not become the only way to use the system. It also calls for public development, community review and acceptance, and removal of special deployer control without multisigs or upgradeable proxies.

The text contains ambiguities and conflicting details. Our requirement mapping and conflict register preserve those questions rather than quietly replacing the specification with a developer's preference. The linked original remains the source; this introduction is a summary.

### What does the recovered R2 message add?

[R2, recovered from zrUfKaKV](https://github.com/Xubu-Trad/caw-lab/blob/canon/layers/R2-020_hex_transposition/MESSAGE.md), describes a shared development process: publish the code, contribute according to the manifesto or clearly agreed changes, review it together and agree on release. It rejects developer backdoors, proxies and multisigs, and says deployment should not leave its builders above ordinary community members.

Its practical lesson for this implementation is that progress must remain possible when any builder disappears. The [reproduction instructions](https://github.com/Xubu-Trad/caw-lab/blob/canon/layers/R2-020_hex_transposition/REPRODUCE.md) establish the recovered bytes; they do not authenticate an author or certify a deployed application. We use the text as a development reference with that distinction intact.

### What is this implementation?

This is a separate community implementation and reference alpha, not an official CAW release or a claim to ownership of CAW. It brings together original implementation work, requirement maps, experimental contracts, independent readers, retained evidence and application interfaces. Reused material retains its provenance and licensing boundaries.

The destination is a system others can reproduce and operate without Xubu's account, infrastructure, credentials or permission. That is a requirement to demonstrate, not a property we claim has already been achieved.

<!-- STABLE_MISSION_END -->

## Where the build stands

**16 December 2026 · Website alpha live · Funded accounts local · Public Sepolia blocked**

[Current roadmap](docs/ROADMAP.md) · [Compare implementations](docs/IMPLEMENTATION_COMPARISON.md) · [Try the archive check without a funded trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/parts/README.md#first-check-for-someone-without-a-trial-archive)

The [public sites](https://cawmmunity.codes/) now put **Explore** at the lower right of each illustrated banner. Drag the seal, or choose **Move** and tap a destination. You can also move it with the arrow keys. **Reset position** restores the default. Each site remembers placement for the current theme in your browser.

You can read the [Journal](https://cawmmunity.tech/#journal) without an account. Sign in with ChatGPT to choose a website name, share pictures, follow someone or reply on the [Boards](https://cawmmunity.tech/#boards). Posts are public, including discussions on the Whispers board. A website name stays in the hosting database. It costs no CAW and reserves no NFT.

The default, **The Moonlit Vale**, follows twelve landscapes from the workshop garden to the cathedral. Open **Theme** to return to a character collection or save your own cover. [Preview the landscapes](https://cawmmunity.tech/?theme=vale#boards) · [See the original Dream](https://cawmmunity.tech/?theme=dream)

| [The lamplit crossing](https://cawmmunity.tech/?theme=vale#boards/crossing) | [The archives](https://cawmmunity.tech/?theme=vale#boards/archive) |
| --- | --- |
| [![Stone bridge above a city in mist](docs/landscapes/vale8.webp)](https://cawmmunity.tech/?theme=vale#boards/crossing) | [![Moonlight through the library’s rose window](docs/landscapes/vale9.webp)](https://cawmmunity.tech/?theme=vale#boards/archive) |

### What happens when a username changes hands?

The [research checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa) contains the funded app and rehearsal. Follow the [current recovery code](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/parts/README.md) on the review branch.

We followed **@nightjar** through a transfer on two local Anvil nodes. The first post still identified its original writer. When another user liked and reCAWed that post after the sale, the 6,000 test CAW went to the account under its new owner.

| Step | Available test CAW | Staked test CAW |
| --- | ---: | ---: |
| Just before the transfer | 109,900 | 100 |
| New owner takes control | 109,900 | 100 |
| Another user likes and reCAWs the earlier post | 115,900 | 100 |
| New owner publishes, unstakes and withdraws 111,000 | 0 | 0 |

The second node replayed all 29 signed transactions, including a rejected withdrawal by the former owner and a like signed for the previous ownership period. Both nodes ran under one operator. The lifetime totals record earnings already credited to the account. Adding them to the balance again would double-count them. [Run the rehearsal](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/release/sepolia/funded-rehearsal.md) · [Inspect the recorded balances](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/release/sepolia/funded-rehearsal.local.json)

- **Staking.** The [42-name test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/integration/local-console/registration/lifecycle/README.md#reproduce-the-larger-pool) went beyond the former 32-name contract limit. Two names owned by the payer were excluded. The local reader still limits a run to 64 profiles, 64 publications including reCAWs and 512 funded actions.
- **Messages.** The [local app](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/integration/local-console/registration/DIRECT_HISTORY.md) supports encrypted history and a signed handoff. Recovery depends on retained keys, a backup or a conversation partner. A transfer cannot erase a copy someone already kept.
- **Images.** The website accepts four pictures per post or reply. A [local signed post](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/integration/local-console/registration/post-media.md) can reference one image by its digest. Back up the media store separately from the chain.

### What still needs an independent check?

The next question is whether an operator with **independently retained history** can recover a funded username while the original builder is offline. Our latest reader reconstructed two local histories from partial exports and four end proofs per trial. [Geth and Python](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/eels/README.md) agreed at eleven heights on each history. Both histories still share an operator.

[ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7760307042) independently reproduced an earlier local handoff. [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7778197677) reproduced 222 historical Sepolia receipts. Independent custody of the new funded ranges is still open. If you can run [the new check](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/parts/README.md), share your revision, the input sources, the result digests or the first missing record. Keep trial transactions, proof files and personal data private.

Public deployment also needs independent checkpoint and finality evidence, review of the [unresolved economic rules](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/sources/SPEC_CONFLICTS.md) and an agreed release decision. Use test data only.

## Review and contribute

| Start here | What to check |
| --- | --- |
| [Manifesto mapping](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/sources/MANIFESTO_REQUIREMENTS.tsv) · [Open questions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/sources/SPEC_CONFLICTS.md) | Trace a proposed rule to the original wording. |
| [Website tests](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/sites/VERIFICATION.md) · [Run the app](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/integration/local-console/registration/OPERATOR.md) | Separate a hosted profile, a fictional sample feed and a wallet on your own machine. |
| [Paired deployments](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa/integration/local-console/registration/quantum/README.md#username-and-social-deployment-domains) | Compare registration, transfer and four social actions across two local deployments. |
| [Earlier progress notes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d7259a54141e2304ac82e6a30420c99c2097cff9/README.md) · [Review history](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/19) | Keep earlier experiments and their review findings tied to the commit that was tested. |

Please include the exact revision, environment, commands, expected result and observed result in [a report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues). Please record failed tests and steps you could not run. Never include a real wallet key or private message.

[Contribution guide](CONTRIBUTING.md) · [Security](SECURITY.md) · [Licensing and third-party boundaries](LICENSE_STATUS.md)
