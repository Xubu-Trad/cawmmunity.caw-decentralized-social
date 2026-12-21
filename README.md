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

**21 December 2026 UTC · Website alpha live · Funded accounts local · Public Sepolia blocked**

[Current roadmap](docs/ROADMAP.md) · [Compare implementations](docs/IMPLEMENTATION_COMPARISON.md) · [Try both archive formats on a public example](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/c052435feda002a27334056964379a6a112666a0/release/sepolia/replay/block-range/logbook/custody-practice.md)

[Arrange the witnessed trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Independent recovery review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/100) · [Compare two Sepolia nodes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/corroborate/origin/OBSERVERS.md) · [DNSSEC evidence](docs/status-20261220/README.md)

**Can someone else restore the name?** [One reader kept receipts. A second ran the transactions without supplied receipts.](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/06c758e5bdbe9155da578397eb56251fe82d2f5b/release/sepolia/replay/block-range/logbook/custody-dual.md) We stopped both local sources before choosing a name. On each of two 170-block trials both paths recovered the same 166 account views, two names, three posts and 12 changes per name. Stake and earnings followed the transfer. The original writer stayed visible. [One operator ran both sides.](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/06c758e5bdbe9155da578397eb56251fe82d2f5b/release/sepolia/replay/block-range/logbook/custody-dual.local.json) Both trials needed the older handling of retained zeros. The ordinary 12-block practice uses a different, two-height proof path.

**What did other holders reproduce?** On the 12-block public example, [ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/100#issuecomment-7897436643) checked all ten exchange steps, 96 historical fields and 16 final fields. [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7897836176) ran both receipt and storage modes, withheld a receipt and recovered after restoring it. Each ran both roles separately on one machine. Neither had independently retained the original funded histories before the outage. That test is **NOT RUN**.

[WD-27 will hold the response streams](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7900929574) and [ahdmesh confirmed the directory copy](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7901815497). [22 December at 16:00 UTC](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7901933507) is a readiness check. Each holder can now [start directly from saved response files](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8b72ffb1769c0aa03cd551c8114302febefa04cf/release/sepolia/replay/block-range/logbook/custody-disk.md), reboot and recover before comparing notes. We still need [an independently operated source and an outside witness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). The outage is not scheduled. A new run cannot establish past possession of the original trials.

[Check the observer reference](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/86dc15e349c776bc9048722ea004251fa2263fc8/release/sepolia/replay/block-range/logbook/custody-reference.md). An outside observer can use their own block headers and four program proofs without requesting usernames or receipts. The two archive holders compare that fingerprint against their own copies before the cutoff. The local exercise refused a valid history from a different trial and a reused reference from another round.

**Where does the first trusted block come from?** [WD-27's separately reported root](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) now constrains the [twelfth read-only Sepolia checkpoint](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8b72ffb1769c0aa03cd551c8114302febefa04cf/release/sepolia/replay/corroborate/origin/PEER.md). Two checks and a disconnected replay reached block 12,381,371. The one-hour validity limit was 07:32 UTC on 21 December. Starting trust is still open. The providers overlapped, and a matching history cannot establish who controlled the original source.

**What happens if a relay goes silent?** In [two local executions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/submission/ROUTES.md), either relay could deliver the same test post. The account paid once, but a duplicate still cost the second relay gas. After an uncertain send, stop and check the outcome before retrying. [One historical wallet gas measurement still disagrees](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/submission/METERING.md).

[ahdmesh reproduced the relay counts](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-7902100814). We [compared two execution engines](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8b72ffb1769c0aa03cd551c8114302febefa04cf/release/sepolia/replay/submission/DIVERSITY.md) on all 38 relay receipts and 43 separate wallet receipts. One wallet setup still disagrees. It used 46,000 gas in the zero-opening replay and 36,800 in the capture. No one has supplied proof of that opening state.

**Should your second name earn part of your own post fee?** The two local models disagree. [Try the calculation and review all 14 choices](docs/community-review/README.md). Holders can describe what feels unfair. Developers can repeat each check and report the first mismatch. [Compare a first post, last-minute stake and a sale](docs/community-review/TIMING.md) against [WD-27's review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109). [Check all five setup steps](docs/community-review/C001.md) in the burn record. No rule or release is approved by this register.

[Earlier 93-header exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/corroborate/origin/LINEAGE.md#reproduce-the-checks) · [Checkpoint 12 and replay steps](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8b72ffb1769c0aa03cd551c8114302febefa04cf/release/sepolia/replay/corroborate/origin/PEER.md)

[Reading 17.3 · Night Gallery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/README.md) is live on [the community site](https://cawmmunity.tech/) (version 39) and [the developer guide](https://cawmmunity.codes/) (version 42). Choose a language on arrival. The Journal translates familiar phrases locally. Longer posts and replies depend on language support on your device. You can always show the original.

**[Try the practice wallet](https://cawmmunity.tech/#wallet).** Choose one of three practice wallets, register a name, deposit, stake, post, like, reCAW and transfer the name. See who gets each fee before confirming. Export the actions **before closing or reloading the page** and recover them in another browser or with [a separate reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/5b2d5c396c3174edf9d5e3d10f42a7143cc09282/sites/common-room/offline/README.md). Practice text goes into that file in plain text. Keep it private. The wallet never connects to a real account. Its actions stay out of the public Journal.

[Read the Journal](https://cawmmunity.tech/#journal) or join a [Board](https://cawmmunity.tech/#boards). Each board keeps its own posts and replies. The Journal brings the public feed together. Discussions take the wider column, and **Draft a post** opens a writing panel. You can attach pictures, animated GIFs, short audio and video. Posts, replies, profile names and Whispers are public. A website name costs no CAW and reserves no NFT.

New pages start in guest mode. To use your profile, sign in with ChatGPT and choose **Continue in this tab**. Reloading closes the Journal controls. Use **Sign out** before leaving a shared computer. Other people using the same browser may see links you saved on this device.

If sign-in or the language download is interrupted, you can start again from the guest view. In [local tests](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/f41f9f0531a0e1037e007754e3d761de1d547220/sites/clear-light/TESTED.md), five browsers cleared the editor and a test draft when the visitor left.

[All 17 illustrated themes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/illustrations.json) open with one selection. **More themes** adds Red Herring, Midnight Arcade, Last Train, Lunar Relay and Low Tide. Tap a banner to animate it, enlarge it for a closer look or pause motion. Start a custom theme from a preset or blank color. Fit or crop a photo and choose the panel color, frame and font. For a quiet page, try Gothic, Tablet, Wire, Folio or Mono in light or dark. Preliminary translations are labeled among 29 language choices.

| [The Old King on the guide](https://cawmmunity.codes/?theme=king) | [Red Herring on the Boards](https://cawmmunity.tech/?theme=herring#boards) |
| --- | --- |
| [![Desktop guide in The Old King](https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/codes-firefox-king.jpg)](https://cawmmunity.codes/?theme=king) | [![Tablet view of the Red Herring Boards](https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/tech-chromium-boards.jpg)](https://cawmmunity.tech/?theme=herring#boards) |

**The Moonlit Vale** remains the default. The two original landscape studies below show how its collection began. [See the phone theme menu](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/tech-webkit-more.jpg) · [Explore the Vale](https://cawmmunity.tech/?theme=vale#boards) · [See the original Dream](https://cawmmunity.tech/?theme=dream)

| [The lamplit crossing](https://cawmmunity.tech/?theme=vale#boards/crossing) | [The archives](https://cawmmunity.tech/?theme=vale#boards/archive) |
| --- | --- |
| [![Stone bridge above a city in mist](docs/landscapes/vale8.webp)](https://cawmmunity.tech/?theme=vale#boards/crossing) | [![Moonlight through the library’s rose window](docs/landscapes/vale9.webp)](https://cawmmunity.tech/?theme=vale#boards/archive) |

### What’s under review?

[Signed-out browser checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/README.md#what-was-checked) covered both domains in phone-sized WebKit, tablet-sized Chromium and desktop Firefox. Each selected all 17 themes. We still need physical-device Safari and Android review and a hosted sign-in check with consenting owners of unrelated accounts. If you see someone else's controls, close the page without using them. Keep personal information out of reports. [Browser feedback](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/102) is welcome.

All [fourteen decisions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/34deddb490b56af130dfde80c7fdd796b68f24c8/release/sepolia/review/comparison) remain open. We checked the pinned manifesto and recovered R2 alongside the Gilgamesh source. Five points overlap enough to rehearse name pricing, syntax, posting, following and expiry of the previous owner’s control. We excluded the disputed registration destination. Agreement between two codebases cannot substitute for the community’s decision.

### What happens when a username changes hands?

The [research checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa) contains the funded app and rehearsal. Follow the [current recovery procedure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/c052435feda002a27334056964379a6a112666a0/release/sepolia/replay/block-range/logbook/CUSTODY.md) on the review branch.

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
