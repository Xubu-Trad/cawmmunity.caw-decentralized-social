# Reading the local portal in English and Japanese

**Local review only. Japanese is a draft.** Thanks to [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/105) for showing how browser translation changed a paid Like into “for example.” The [four product-label changes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/d00dc193cd553c88c7eb20b5a0edee689c26b357) carry [WD-27's patch](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/b119673268a44d459956ec0236d20a7a845299e8) onto this branch.

## Please check the wording

Compare the matching English and draft Japanese entries in [portal-messages.mjs](portal-messages.mjs). The wallet has 97 messages, the social view has 138 and the older Following receipt reader has 65. [payment-terms.mjs](payment-terms.mjs) still supplies the separate payment review. The first choice respects a saved English or Japanese preference, then a Japanese browser locale, otherwise English. An unavailable preference store does not prevent a manual switch.

A useful report gives the section, key, current wording, the wording you would use and what a reader might misunderstand. Particularly useful checks include these.

| Check | Expected distinction |
| --- | --- |
| Like, reCAW, Follow | A paid action shows its CAW cost. The cost comes from the action quote. |
| New name | Its price is separate from the transaction gas. A website name reserves nothing. |
| Deposit, withdrawal, approval | Distinguish the test wallet, the username account and which way funds would move. A change of language clears a pending price or review. The amount typed remains. |
| Shared post | The wallet at original publication, the present holder and the credited name are separate fields. A missing recipient stays unknown. |
| Missing history | Leave an unmatched reply reference visible. When the original is absent, withhold its action buttons. Do not silently substitute a current payment for an unresolved one. |
| Missing or mismatched picture | Retain the post and its reference without rendering the missing picture. |
| Following | Switching languages preserves the open receipt without requesting the name again. The existing periodic refresh continues. |

The local funded wallet, Journal composer, replies, profiles and Following view use a choice in the page. A language change leaves public text and typed drafts alone. The label catalog only accepts plain text with matching value placeholders. Exact amounts and product labels request that the browser skip automatic translation. That browser hint cannot guarantee how a particular translation extension behaves.

Some older tools, operating instructions, board art, provider errors and technical evidence stay in English. This work does not alter the website, authority, fee schedule, signature rules or the read verifier. It does not change the older package's pinned source manifest. Keep the previous package separate and never override its mismatch check.

## Reading a reCAW after a transfer

[The follow-up wording review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/105#issuecomment-8137650932) separated the writer’s wallet at publication from the current owner's wallet. The [local reader](lifecycle/reader.mjs) checks publication against the owner's authority at the event. It keeps the original wallet on a reCAW and reads the credited username from the recipient account after checking the payment event. A reCAW sender is a separate role.

The note appears only when both wallet addresses are present, nonzero and different, ignoring case. It says nothing about how many transfers occurred. Matching wallets can hide a transfer out and back. The credit row puts the name before the exact amount. An omitted field means the name is unknown here. It cannot prove there was no payment or identify a wallet as the payee.

The browser fixtures include artificially incomplete display records to exercise the fallback. They do not change what the verifier accepts. Language and display checks can run separately from the recovery rehearsal.

## Reproduce without an account

Use a clean local checkout of `review/local-payment-terms`. From this directory, a standalone wording and formatting check uses only Node built-ins.

~~~bash
node --test test-portal-messages.mjs
~~~

For the full comparison use the locked dependencies of the parent local console, Python 3, Playwright and the three local browser engines. Run without a personal browser profile, wallet, private keys, live provider or server.

~~~bash
node --test test-payment-terms.mjs test-payment-evidence.mjs test-funded-actions.mjs test-portal-messages.mjs
export CAW_UI_ENGINES=chromium,firefox,webkit
python3 test-payment-terms.py
python3 test-portal-messages.py
~~~

The browser checks intercept fixture requests and provide a simulated read-only wallet. Each engine runs six payment review cases at 390, 820 and 1440 pixels in two locales, three longer journeys at the same widths and one storage-denied case. Set `CAW_CAPTURE` to an existing private output directory for optional fictional examples. A successful run tests presentation and refusal states. It cannot establish Japanese approval, a physical Safari result, acceptance of a receipt by an independent verifier or a real funded recovery.

Corrections belong in [#105](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/105). Never include an account, address, public or private message history, personal screen recording or browser credentials in a wording report.
