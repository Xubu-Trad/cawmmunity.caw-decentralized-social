# What if the original team disappeared?

This note compares the supplied [TED interview with Vitalik Buterin](https://youtu.be/2zplQdnphJE) with the pinned [manifesto](../../../../sources/primary/manifesto-pinned.md) and the [recovered R2 text](../../../../sources/primary/r2-message.txt). The interview is an engineering reference. The CAW texts supply the criteria. The conclusions below are our implementation choices. Neither speaker nor deployer has endorsed this package.

## Can a different operator prove the same result?

At [01:10](https://youtu.be/2zplQdnphJE?t=70) Buterin describes cooperation without a single intermediary. At [02:48](https://youtu.be/2zplQdnphJE?t=168) he proposes a practical test of whether any one organization is indispensable.

The manifesto, lines 6–11 and 71–84, requires the system to survive any one person and allows different frontends. R2 lines 3 and 11–13 reject waiting on a privileged developer. That suggests a test anyone can run. Save a public block, disconnect the original service, reconstruct its before and after proofs from the archived execution witness and check them against a separately chosen starting root. The [offline exercise](README.md) does that for the two beacon contract slots. It does not require the author's website, an indexer or an account.

The funded collector uses approved contract addresses supplied by the reader. It tries only the sources the reader selects and repeats all checks from scratch when changing sources. It never accepts an archive's word about balances. Operators can see query metadata. A self-operated archive avoids sending those requests to a third party. Historical access, initial root authentication and actual funded Sepolia deployment are still dependencies. Being able to replace a provider does not establish permanent availability.

## Can someone participate without giving anyone control?

At [04:34](https://youtu.be/2zplQdnphJE?t=274) Buterin distinguishes open participation at the base layer from the community's work helping people take part. The manifesto lines 22–28 and R2 lines 5–7 call for public development, peer review and agreement. The [reader for both sites](../../../../sites/agency/) works as a single offline file. It shows the open decisions, original passages, competing interpretations and their consequences.

For example, a person can compare ten likes under the two readings. The payer spends 20,000 test CAW either way. In the all-direct reading, authors get 20,000. In the trial, authors get 16,000 and eligible stakers get 4,000. The difference matters even when the headline fee stays the same. Similarly the trial mint recipient differs from the zero address in the text. The software leaves both questions open.

## What work should the computer do?

At [06:14](https://youtu.be/2zplQdnphJE?t=374) and [07:12](https://youtu.be/2zplQdnphJE?t=432) Buterin distinguishes reducing the work of understanding a decision from giving a model privileged access. At [09:58](https://youtu.be/2zplQdnphJE?t=598) and [11:01](https://youtu.be/2zplQdnphJE?t=661) he discusses repetitive tasks and the cost of substituting a model for the people involved.

The manifesto lines 40–47 give control to the NFT owner. R2 lines 6–7 and 11 reject anyone else's special authority. We automate proof retrieval, replay, comparisons and arithmetic. The funded summary shows available credit including pending rewards, staked principal and historical earnings. It does not re-add earnings to the total. The reader can inspect the original passages and disagree. Neither tool has a signer, a vote, an approval channel or a dependency on an AI service.

The [private AI example at 08:13](https://youtu.be/2zplQdnphJE?t=493) is exploratory. We found no basis to share DMs or private keys, let a model decide access, or delegate a person's vote. R2 line 13 expressly rejects a DAO, growth fund and support token. The proposals here change no fees, settlement rules, ownership rights or moderation powers. They preserve the separation between a frontend and the protocol. Community review and agreement remain necessary.
