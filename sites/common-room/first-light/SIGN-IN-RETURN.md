# Returning to the Journal after a sign-in error

30 December 2026 UTC · Reading 17.4.8 · [Reader feedback](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107) · [Test source](sign-in-return.mjs) · [Results](sign-in-return.json)

**The Mac Safari report remains open.** A reader could not sign back in on Mac Safari and could re-enter on Chrome after going back and choosing again. That is a reported experience. We could not test the actual account chooser, security key, platform session or that device. Errors before the Journal regains control need separate investigation. No requirement to use Chrome or change security settings follows from this test.

## What the local test does

The test runs the exact [website build](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/eabe039bf734c8f6ae1cd57b7406222cfb745354/sites/common-room/first-light) with an in-memory database, a local account chooser and fictional visitors. It accepts only a loopback origin. The browser test blocks requests to other origins and requests other than GET. It also blocks personal feed requests until the visitor chooses to continue. Opening an account in another browser is never required.

Each engine tries the following interruptions from a fresh context and after a previous visitor used the same browser and reloaded. In the returning case the previous visitor left the optional refresh box off. A fictional login cookie persists. The Journal must show a guest on reload, without a personal read. The next confirmation selects a different fictional profile.

| Interruption | Required behavior |
| --- | --- |
| Local error before the account chooser | Going Back shows guest controls. A new sign-in can start. |
| Local error after choosing | Going Back returns to the fixture chooser. The visitor must select the account again. |
| Selection succeeds but the tab marker is absent | Keep the page public. The user must explicitly start again. |

Every retry requires a separate confirmation in the tab before personal data is requested. The address no longer includes a marker at that point. The test verifies the intended profile after confirmation, signs out and returns to the guest Journal. It checks for zero writes, premature personal reads, unexpected network requests and page errors.

| Engine | 1440 × 900 Japanese | 390 × 844 English |
| --- | ---: | ---: |
| Microsoft Edge 159.0.4402.78 | 6 | 6 |
| webkit 26.0 | 6 | 6 |
| firefox 146.0.1 | 6 | 6 |

These 36 cases exercise the Journal’s return handling. They cannot reproduce a particular provider error page, real cross-site redirects, a physical phone, a system passkey prompt or Safari on macOS. We have no evidence that the reported error was fixed. Keep provider error numbers and account details out of public discussions.

## Reproduce

Use Node 24, the [paired build](ART-AND-QUOTES.md) and a compatible Playwright browser driver in an isolated environment. From this directory run the following with PAIR set to the built pair. Set CAW_PLAYWRIGHT to the installed driver if needed. Use a separate matching CAW_BROWSER per engine, or leave it unset with the corresponding browsers installed. The sign-in test only starts a disposable local server. Keep the test, shared fixtures and website at the same revision as this report. To compare against the recorded worker, rebuild the pair with the release identifier and date below. Set BASE_PAIR to the pinned Reading 17.3 pair and PAIR to a new destination. If using an existing matching pair, skip the build command.

~~~sh
node build.mjs "$BASE_PAIR" "$PAIR" eabe039bf734c8f6ae1cd57b7406222cfb745354 2026-12-29
node sign-in-return.mjs "$PAIR" chromium
node sign-in-return.mjs "$PAIR" webkit 390
node sign-in-return.mjs "$PAIR" webkit 1440
node sign-in-return.mjs "$PAIR" firefox
~~~

The recorded Chromium run used the Edge executable. WebKit and Firefox were Linux builds in a loopback-only guest. WebKit required the existing local shared libraries in its launcher path. The first WebKit launch failed before the site loaded. After the libraries were available, a combined WebKit run stopped while opening the phone view. The host also reported zero free space. We did not establish a cause. For WebKit the two widths passed in separate processes. We limited the Linux desktop test to 1,370 MiB of memory and disabled swap for that run. The host reported zero free space again, even though this time the test finished. Keep room for browser profiles and system memory when reproducing. The optional width argument and shorter error messages were added after the Edge and Firefox runs. Those runs exercised both widths in the same process with the same scenarios and checks.

The first Edge harness missed the redirected step in the lost-marker case. An explicit interruption counter caught the omission. The corrected test changes the destination in the fake chooser before it sends its redirect and requires exactly one interruption. No shipped code changed for any of these checks.

## Separate signed-out translation check

On the public Journal, Edge loaded the later Japanese reply in its parent discussion, fetched four language files, switched to English, restored the original and checked the translation on reload at both widths. The test used only public reads. The report excludes the reply text and its translations. It checks display and persistence. It cannot certify the wording. Public material may change or be removed.

In the public results, `anchorCheck` is false because the word checks for the earlier example apply only to reply 14 in thread 13. The new reply was tested for display, original text and reload only. The `marked` and `blocked` fields in `opened` and `reloaded` describe a delivery issue already tracked in the [release results](READING-1748.md). The delivered HTML included one extra inline element with challenge markers. The browser recorded script policy refusals. We could not verify its source. The policy remains in force. All four language files returned 200.

~~~sh
node journey.mjs tech "$PAIR" "$OUT/phone" chromium read-reply 390 14 19
node journey.mjs tech "$PAIR" "$OUT/desktop" chromium read-reply 1440 14 19
~~~

Use a new output folder under an existing OUT directory for each read. The two public checks are optional. They do not open the sign-in flow. They have no bearing on independent recovery, checkpoint authentication or a protocol release.
