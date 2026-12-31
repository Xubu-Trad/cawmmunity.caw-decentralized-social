# Reading 17.4.18 · Direct links and readable amounts

31 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c/sites/common-room/first-light/question) · [Public checks](question/reading-17418-live.json) · [Earlier local checks](READING-17418-CANDIDATE.md)

The [Journal site](https://cawmmunity.tech/) and [developer guide](https://cawmmunity.codes/) are public. A reader opening [the example from a shared link](https://cawmmunity.codes/?theme=punk#question-05) can choose a language and a reading style without the page leaving the question below the screen. In Spanish, the amount in the question and the table now reads **2.000** in both places. The 29 local language checks cover six number formats. The translations are preliminary.

A public like is free. The exercise asks who would receive a hypothetical 2,000 test CAW. The two readings remain open. You can type a response locally without an account. Copy it before leaving. It is never submitted by the exercise.

## Publication

| Public domain | Version | Published UTC | Sites revision | Worker bytes | Previous version |
| --- | ---: | --- | --- | ---: | ---: |
| [cawmmunity.codes](https://cawmmunity.codes/) | 62 | 18:07:56 | `1e67b8a3647b85bec923bf4f5237a85bf0d9075f` | 33,277,133 | 61 |
| [cawmmunity.tech](https://cawmmunity.tech/) | 58 | 18:09:15 | `7cd9b8733871d58dab885a1eb4251506e6adab46` | 33,411,601 | 57 |

Both deployment records reported success. We checked the source and saved archive of each current version. Relative to [17.4.17](READING-17417.md), only the two HTML files, social script and generated worker changed on each site. Each retained all 837 WebP files. Database bindings, migrations, account access and game rules stayed in place. The previous versions are the rollback targets. No restore of Journal data is part of a website rollback.

## What we observed on the public domains

* **72 of 72 signed-out visits passed.** Edge, Firefox and Linux WebKit each checked eight fresh homepages, eight direct links and eight visits covering guest play, access to the table or guide notices. The direct Spanish link on the guide at 375 × 730 with Plain Light passed in all three. In the [previous reading](READING-17417.md) this path failed in WebKit.
* **Nine cross-domain journeys passed.** English, Japanese and Persian each carried from the public homepage to the guide and back to the Journal in every engine. The signed-out checks allowed reads only.
* **Separate keyboard checks found a limitation.** Edge and Firefox each completed eight visits and 104 keyboard steps. WebKit stopped on the second visit when focus reached the Japanese draft before it scrolled into view. After allowing two animation frames, all eight routes completed in new sessions. On the Journal site at 390 × 844, only 38 of the 130 CSS pixels of the field were visible after scrolling. The field had keyboard focus. A reader needed to scroll to see the rest. The first failure remains in the record.
* **Strict whole-page comparison still flags a difference.** Both main elements, navigation order, CSS, client script and companion redirects matched. Both HTML responses contained one extra Cloudflare challenge script outside the main element. On a separate read, excluding that one script reproduced each expected hash. The strict test still flags differing bytes. This does not independently authenticate added code.
* The phone and tablet checks use browser dimensions. Physical Safari and Android, screen-reader operation and live member pairing remain unverified. No public chat or account was used. The site operator can see table activity and messages. Keep recovery information private.

## Check it yourself

For a manual check, start at the [Spanish test link](https://cawmmunity.codes/?theme=punk#question-05) in a fresh 375 × 730 window. Choose Español and Plain Light without scrolling. Check the heading after the font settles. Compare the question's number with the table. In a new window, open the [homepage](https://cawmmunity.tech/) without a fragment and check that it starts at the top.

For automated checks use Node 24, the [browser prerequisites and pair builder](question/README.md) from the release source above, and the [updated verified file list](question/front-pages.json). Run the following from the question directory, using new output paths each time. Use the new file list beside the checker and the [keyboard check added after the application revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/a276498bf251019393e8a5ac4685ad8be580ef1a/sites/common-room/first-light/question/first-keyboard.mjs) beside the browser check. Exit 2 indicates a full-page discrepancy. Stop if the version or a source file changed.

```sh
node review-home.mjs
node browser.mjs "$CAW_QUESTIONS" "$OUT/home" public chromium
node ../table/browser.mjs "$CAW_QUESTIONS" "$OUT/table" public chromium
node cross-entrance.mjs "$CAW_QUESTIONS" "$OUT/link" public chromium
node first-keyboard.mjs 17.4.18 "$OUT/keys.json" chromium
```

Repeat with `firefox` and `webkit` and their matching executables. The original keyboard check samples immediately. To compare timing, inspect the field rectangle on focus and again after two animation frames without scrolling it in the test.

[Independent recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays on hold. The website release proves no separate archive custody, trusted recent checkpoint, agreement about costs or public protocol readiness. No signing or real payments.
