# cawmmunity.caw — decentralized social

[![A moonlit workshop above a garden of white flowers](integration/local-console/registration/web-art/vale0.webp)](https://cawmmunity.tech/?theme=vale)

[Public Journal](https://cawmmunity.tech/#journal) · [Hunter’s Boards](https://cawmmunity.tech/#boards) · [Developer guide](https://cawmmunity.codes/) · [Funded account rehearsal](release/sepolia/funded-rehearsal.md)

**For community review** · [See 12 proposed mobile and desktop screens in four languages](sites/reader-review/gallery/README.md). The screenshots show a local pre-testnet build. Website publication is on hold.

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

**13 December 2026 · Website alpha live · Funded accounts running locally · Public Sepolia deployment blocked**

**[Try the wallet and relay review package](release/sepolia/browser/adapter/README.md)**

The new wallet preview can read a Sepolia account and check its balance against a block hash you supply. You can build a copy on another host. The preview has no transaction controls.

In the separate local rehearsal, choose who pays for gas. Send from your wallet or choose one of two sponsors. If one goes offline before delivery, switch to the other without signing twice. If the response goes missing after delivery, recover the transaction by checking its status. The walkthrough covers both cases on desktop and a touch viewport, including a sponsor restart. Public funded transactions and independent review of this revision remain outstanding.

**[Sepolia package for independent review](release/sepolia/review/README.md)** · [Proposed rules](release/sepolia/review/rules-v1.md) · [Three-person acceptance test](release/sepolia/review/acceptance.md)

In the funded local wallet and Journal, open a transaction to compare the name’s owner, ownership epoch, available balance, stake and earnings before and after the block. For a like, reCAW or follow you can see both sides of the payment. The wallet can check a saved hash again without another signature. See the [setup instructions](release/sepolia/README.md#reproduce-the-funded-candidate) for the additional browser dependencies.

The [review manifest](release/sepolia/review/manifest.json) binds this revision’s contract records, browser checks and replay evidence. The public verifier was tested separately with a historical Sepolia block. No public CAW contract has been approved. The [review stages](release/sepolia/review/stages.md) keep previous local results separate from public acceptance.

You can read the [Journal](https://cawmmunity.tech/#journal) without an account. Sign in with ChatGPT to choose a website name, share pictures, follow someone or reply on the [Boards](https://cawmmunity.tech/#boards). Posts are public, including discussions on the Whispers board. A website name stays in the hosting database. It costs no CAW and reserves no NFT.

The new default, **The Moonlit Vale**, follows twelve landscapes from the workshop garden to the cathedral. Open **Theme** to return to a character collection or save your own cover. [Preview the landscapes](https://cawmmunity.tech/?theme=vale#boards) · [See the original Dream](https://cawmmunity.tech/?theme=dream)

| [The lamplit crossing](https://cawmmunity.tech/?theme=vale#boards/crossing) | [The archives](https://cawmmunity.tech/?theme=vale#boards/archive) |
| --- | --- |
| [![Stone bridge above a city in mist](integration/local-console/registration/web-art/vale8.webp)](https://cawmmunity.tech/?theme=vale#boards/crossing) | [![Moonlight through the library’s rose window](integration/local-console/registration/web-art/vale9.webp)](https://cawmmunity.tech/?theme=vale#boards/archive) |

### What happens when a username changes hands?

This research branch contains the funded app and the local Sepolia rehearsal. See the [setup guide](integration/local-console/registration/OPERATOR.md) before running `npm run social` from the repository root. Use a fresh local home and disposable test accounts.

We followed **@nightjar** through a transfer on two local Anvil nodes. The first post still identified its original writer. When another user liked and reCAWed that post after the sale, the 6,000 test CAW went to the account under its new owner.

| Step | Available test CAW | Staked test CAW |
| --- | ---: | ---: |
| Just before the transfer | 109,900 | 100 |
| New owner takes control | 109,900 | 100 |
| Another user likes and reCAWs the earlier post | 115,900 | 100 |
| New owner publishes, unstakes and withdraws 111,000 | 0 | 0 |

The second node replayed all 29 signed transactions, including a rejected withdrawal by the former owner and a like signed for the previous ownership period. Both nodes ran under one operator. The lifetime totals record earnings already credited to the account. Adding them to the balance again would double-count them. [Run the rehearsal](release/sepolia/funded-rehearsal.md) · [Inspect the recorded balances](release/sepolia/funded-rehearsal.local.json)

- **Staking.** The [42-name test](integration/local-console/registration/lifecycle/README.md#reproduce-the-larger-pool) went beyond the former 32-name contract limit. Two names owned by the payer were excluded. The local reader still limits a run to 64 profiles, 64 publications including reCAWs and 512 funded actions.
- **Messages.** The [local app](integration/local-console/registration/DIRECT_HISTORY.md) supports encrypted history and a signed handoff. Recovery depends on retained keys, a backup or a conversation partner. A transfer cannot erase a copy someone already kept.
- **Images.** The website accepts four pictures per post or reply. A [local signed post](integration/local-console/registration/post-media.md) can reference one image by its digest. Back up the media store separately from the chain.

### What still needs an independent check?

[ahdmesh and WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) independently reproduced the funded handoff at `bcc12d85`. Both reported **PASS_WITHIN_SCOPE** using the same local harness. The [Sepolia candidate](release/sepolia/README.md) stays blocked for public deployment.

### What can I verify on Sepolia today?

Open the [developer guide](https://cawmmunity.codes/#release) and choose **Compare blocks**. Your browser asks PublicNode and ethPandaOps for the block each reports as finalized and checks its hash and its link to the previous block. You can [check the saved headers offline](release/sepolia/observer/README.md). Agreement leaves consensus and finality unverified.

The [command-line light client](release/sepolia/observer/ROTATION.md) checks signed finality proofs. In a public Sepolia run it crossed two committee boundaries and verified the intervening checkpoint. The starting root still needs an external source of trust. You can replay the evidence offline without a wallet.

The [deployment reader](release/sepolia/observer/deployment.md) also compares four contracts against a separately reviewed record. It matched two local Anvil nodes and rejected 11 altered cases. There is no public CAW deployment record for this candidate. No wallet is needed for the reader.

Public deployment also needs independent checkpoint and finality evidence, review of the [unresolved economic rules](sources/SPEC_CONFLICTS.md) and an agreed release decision. Use test data only.

## Review and contribute

| Start here | What to check |
| --- | --- |
| [Manifesto mapping](sources/MANIFESTO_REQUIREMENTS.tsv) · [Open questions](sources/SPEC_CONFLICTS.md) | Trace a proposed rule to the original wording. |
| [Website tests](sites/VERIFICATION.md) · [Run the app](integration/local-console/registration/OPERATOR.md) | Separate a hosted profile, a fictional sample feed and a wallet on your own machine. |
| [Paired deployments](integration/local-console/registration/quantum/README.md#username-and-social-deployment-domains) | Compare registration, transfer and four social actions across two local deployments. |
| [Earlier progress notes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/a7f110ca564135f5d12df998f1053f3a0538b835/README.md) · [Review history](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/19) | Keep earlier experiments and their review findings tied to the commit that was tested. |

Please include the exact revision, environment, commands, expected result and observed result in [a report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues). Please record failed tests and steps you could not run. Never include a real wallet key or private message.

[Contribution guide](CONTRIBUTING.md) · [Security](SECURITY.md) · [Licensing and third-party boundaries](LICENSE_STATUS.md)
