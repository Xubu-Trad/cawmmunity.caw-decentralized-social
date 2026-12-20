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

**20 December 2026 UTC · Website alpha live · Funded accounts local · Public Sepolia blocked**

[Current roadmap](docs/ROADMAP.md) · [Compare implementations](docs/IMPLEMENTATION_COMPARISON.md) · [Try the archive check without a funded trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ebfc156b7ea1163cf39cde4440e9efbc391c4657/release/sepolia/replay/block-range/logbook/README.md#try-it-from-a-clean-checkout)

[Independent recovery review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/100) · [DNSSEC evidence](docs/status-20261220/README.md)

**Can someone else restore the name?** An offline receiver rebuilt 166 account snapshots in each of two local trials. It refused a missing transfer and a transfer from the other history. The correct missing record restored the account, including the earlier writer, stake and earnings. Both copies were held by one operator. [We asked two outside reviewers](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7895613526) to report what they already held and whether they could [recover with the builder offline](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ae04b96ae971d3683e6a8ae4de3111271ce21b2e/release/sepolia/replay/block-range/logbook/CUSTODY.md).

**Can the archive choose the starting point?** We obtained a root from two pinned execution sources, verified a separate beacon header, then matched [nine observations](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ae04b96ae971d3683e6a8ae4de3111271ce21b2e/release/sepolia/replay/corroborate/origin/README.md) through 343 committee transitions at Sepolia block 12,378,975. This is a historical check. A different operator still needs to authenticate a fresh root outside these services. No public CAW contract or funds were involved.

[Reading 17.2 · The Common Room](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/a3a06d4b3cf474772d404bdd6cfa10d25107a026/sites/common-room/display/README.md) is live on [the community site](https://cawmmunity.tech/) (version 37) and [the developer guide](https://cawmmunity.codes/) (version 40). This update keeps the frame aligned as you turn the screen. Choose a language on arrival. The Journal translates familiar phrases locally. For longer posts and replies the result depends on support for that language pair on your device. You can always show the original.

**[Try the practice wallet](https://cawmmunity.tech/#wallet).** Choose one of three practice wallets, register a name, deposit, stake, post, like, reCAW and transfer the name. See who gets each fee before confirming. Export the actions **before closing or reloading the page** and recover them in another browser or with [a separate reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/5b2d5c396c3174edf9d5e3d10f42a7143cc09282/sites/common-room/offline/README.md). Practice text goes into that file in plain text. Keep it private. The wallet never connects to a real account. Its actions stay out of the public Journal.

[Read the Journal](https://cawmmunity.tech/#journal) or join a [Board](https://cawmmunity.tech/#boards). Each board keeps its own posts and replies. The Journal brings the public feed together. Discussions take the wider column, and **Draft a post** opens a writing panel. You can attach pictures, animated GIFs, short audio and video. Posts, replies, profile names and Whispers are public. A website name costs no CAW and reserves no NFT.

New pages start in guest mode. To use your profile, sign in with ChatGPT and choose **Continue in this tab**. Reloading closes the Journal controls. Use **Sign out** before leaving a shared computer. Other people using the same browser may see links you saved on this device.

If sign-in or the language download is interrupted, you can start again from the guest view. In [local tests](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/f41f9f0531a0e1037e007754e3d761de1d547220/sites/clear-light/TESTED.md), five browsers cleared the editor and a test draft when the visitor left.

[All twelve illustrated themes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/c41ab9573c1efe3dd6e1c9fcf842162f6f6a6de9/sites/common-room/display/README.md#were-any-theme-previews-missing) are available with one selection. Start a custom theme from a preset or a blank color, fit a photo without cropping or choose the crop, and pick a panel color, frame and font. For a quiet page, try Gothic, Tablet, Wire, Folio or Mono in light or dark. The language menu labels preliminary translations in a list of 29 choices.

| [The Old King](https://cawmmunity.tech/?theme=king) | [A Hunter’s Dream II](https://cawmmunity.codes/?theme=hunter) |
| --- | --- |
| [![The Old King on the Journal homepage](https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/ce7a67707d4c0a55e417238a2f527c9374ec278c/sites/common-room/art/tech-king.webp)](https://cawmmunity.tech/?theme=king) | [![The hunter from the guide’s second dream](https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/ce7a67707d4c0a55e417238a2f527c9374ec278c/sites/common-room/art/codes-hunter.webp)](https://cawmmunity.codes/?theme=hunter) |

The default, **The Moonlit Vale**, follows twelve landscapes from the workshop garden to the cathedral. Open **Theme** to return to a character collection or save your own cover. [Preview the landscapes](https://cawmmunity.tech/?theme=vale#boards) · [See the original Dream](https://cawmmunity.tech/?theme=dream)

| [The lamplit crossing](https://cawmmunity.tech/?theme=vale#boards/crossing) | [The archives](https://cawmmunity.tech/?theme=vale#boards/archive) |
| --- | --- |
| [![Stone bridge above a city in mist](docs/landscapes/vale8.webp)](https://cawmmunity.tech/?theme=vale#boards/crossing) | [![Moonlight through the library’s rose window](docs/landscapes/vale9.webp)](https://cawmmunity.tech/?theme=vale#boards/archive) |

### What’s under review?

[Live checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/5b2d5c396c3174edf9d5e3d10f42a7143cc09282/sites/common-room/reading/public-171.json) passed in ten fresh desktop, tablet and phone browser sessions. Installed Chrome and Edge also checked 48 frame positions through size changes and rotation. Local tests used fictional accounts, including separate browsers, account changes and slow responses. We still need the hosted sign-in check on unrelated physical devices. If you see someone else’s controls, close the page without using them. Keep personal information out of public reports. [Browser feedback](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95) is welcome.

All [fourteen decisions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/34deddb490b56af130dfde80c7fdd796b68f24c8/release/sepolia/review/comparison) remain open. We checked the pinned manifesto and recovered R2 alongside the Gilgamesh source. Five points overlap enough to rehearse name pricing, syntax, posting, following and expiry of the previous owner’s control. We excluded the disputed registration destination. Agreement between two codebases cannot substitute for the community’s decision.

### What happens when a username changes hands?

The [research checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa) contains the funded app and rehearsal. Follow the [current recovery code](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/f497e358ea835e7eaa1e675e58aba53e01305bf7/release/sepolia/replay/block-range/logbook/README.md) on the review branch.

What if a site loses both its balances and its copy of the posts? [We rebuilt a transferred name and its public activity](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/a3aa0885afea8c03e79d023f04eccdc18bf34c4a/release/sepolia/replay/block-range/eels/REBUILD.md) using block headers, transaction data and four program account proofs. At two heights in each of two local histories the original writer, new holder and balances matched. We stopped both recovery jobs and started them again. Neither interruption returned a partial result or changed an input. Both archives still belong to one operator. [An independent repeat](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) is needed.

If the posts are missing, can we still recover the holdings? Our [selective reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/9972212cb12c00f65817017b71c26bbf7ff4fc5a/release/sepolia/replay/block-range/state/HOLDINGS.md) checked all eight local account views without the post bodies. It asked a replacement source for two missing registry keys at the original block. The result stays marked `INCOMPLETE_HISTORY`. Both trial archives were held by the same operator. [Independent custody is still open](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7877522360).

The [inventory reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ebfc156b7ea1163cf39cde4440e9efbc391c4657/release/sepolia/replay/block-range/logbook/INVENTORY.md) collects the evidence for every name observed in a small trial before disconnecting. An operator can then pick a name offline. Eight account views matched the previous executions. The same operator supplied the missing records. [ahdmesh repeated the earlier checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7798730431) with the available data. A separately held funded archive is still needed.

[WD-27 reproduced 119 checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7843616902) on the previous package and pointed out an extra round trip when the whole staking response is missing. [The updated reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/6496b11a7970781e875b04d6e6e83eb780a0e616/release/sepolia/replay/block-range/state/HOLDINGS.md#when-the-opening-pool-response-is-missing) can request the original eight entries together or start with the smaller set and ask for more only if required. Both approaches recovered the same invented account before and after packing.

[ahdmesh independently checked the two strategies](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7877886179). The reader passed 133 tests, matched 110 account calculations and refused all 184 early reads. In a later [offline recovery trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/a2643e87fb52c486998e5b0a7aa334df17d8803f/release/sepolia/replay/block-range/state/REOPEN.md), neither of two partial copies could answer alone. With the original sources stopped, the reader combined the copies and used a third source for any missing staking proofs. All ten account views matched. One person ran all three sources. An independent custodian and a full account history are still needed.

[ahdmesh checked the earlier author and later balances](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7889074592) and [reproduced the two-height storage recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7890040737). Eight incomplete reads returned no account. After restoring the missing evidence, all eight reads matched, including four rebuilt files. That exercise used invented records.

We followed **@nightjar** through a transfer on two local Anvil nodes. The first post still identified its original writer. The like and reCAW after the transfer cost 6,000 test CAW in total. The name earned 3,600 directly. The remaining 2,400 went to the staking pool. In this trial the same name earned that whole share too. [See the two checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/9972212cb12c00f65817017b71c26bbf7ff4fc5a/release/sepolia/replay/block-range/logbook/ACTIVITY.md).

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

**Can the account come back if the builder disappears?** The new [receipt recovery test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/f497e358ea835e7eaa1e675e58aba53e01305bf7/release/sepolia/replay/block-range/logbook/FRAGMENTS.md) joins records from two incomplete archives, even when a single block is split between them. In two locally retained 170-block runs, substituting a transfer receipt from the other history failed. Restoring only the correct receipt matched all eleven earlier views of each history, regardless of delivery order. The four-height invented run also kept the earlier writer and checked the new holder’s deposit, post and withdrawal.

**The remaining gap is custody.** One operator made and kept these datasets. A separate operator needs to retain their own evidence before the builder goes offline and authenticate the starting point independently. Please [report what you can reproduce](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) with your revision, counts and any omitted steps. Do not post a private archive.

The [funded-name reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/59a45402b3e4b6f88449634f8576377a90454389/release/sepolia/replay/block-range/logbook/GATHER.md) can now rebuild both the account and the posts from the same retained history. After an interruption, the other store supplied just the three missing proofs. The names were chosen offline. This used invented accounts under a single operator.

On Sepolia, [a reader checked an eighth observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/2c1a69a006a7b3ee34c619050f72e54a633204e4/release/sepolia/replay/corroborate/CONTINUE.md) after a committee change. It verified 228 receipts and recovered the same two historical test account readings offline. Removing one proof left a precise request for that proof and withheld both views. Starting without any account files, it got all eight proofs from ethPandaOps and the connecting history from Thirdweb. When we stopped after three proofs, the next run only needed five more. This exercise checks Ethereum history. The starting root still depends on the operator, and there is no public funded Community.CAW deployment.

In an earlier [public Sepolia check](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/2703428c27f534f91f0712896ed244fecbf34d25/release/sepolia/replay/corroborate/ROTATIONS.md), one archive supplied 251 historical committee updates. Another supplied 87 missing periods. With the original history link and one side of each block and receipt set unavailable, the reader still verified all 152 transactions at block 12,373,674. [Repeat the two account checks offline](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/0fea5a4de435508a91324a99af9d9e97ff9797ef/release/sepolia/replay/corroborate/HANDOVER.md) or [rebuild the browser and contract records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/9ac12a1f56c9993752e3aa370a28a97a23533778/release/sepolia/replay/corroborate/RECEIVER.md). The browser rejected the expired observation on its real clock.

[ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7791919378) confirmed the reporting correction. [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7792593230) reproduced 222 historical Sepolia receipts and 24 test combinations and [checked the invented storage exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7793046501). [WD-27’s later review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7843616201) confirmed the reader stops before scanning history when the binary review is missing or disagrees. The verified repeat used shared inputs. We still lack a separate copy of the funded trials with a separately trusted end hash.

[Try the public exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/9972212cb12c00f65817017b71c26bbf7ff4fc5a/release/sepolia/replay/block-range/logbook/README.md#try-it-from-a-clean-checkout) without a wallet or a trial archive. If you have matching retained records, [test with the builder offline](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/9972212cb12c00f65817017b71c26bbf7ff4fc5a/release/sepolia/replay/block-range/logbook/RETENTION.md#what-an-outside-archive-operator-can-do) and [report the revision, acquisition method, digest or first missing record](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). Keep raw records, account data and access details private.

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
