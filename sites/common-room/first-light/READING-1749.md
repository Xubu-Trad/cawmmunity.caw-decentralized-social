# Reading 17.4.9 · First Light

30 December 2026 UTC · Public website release

**The [funded recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains on hold.** No outage, collection, delivery or restart is scheduled. Two separately held archives, a recent outside reference, a private verification route and an independent witness still need confirmation. Nothing here starts a protocol exercise or changes its instructions. Public Sepolia, signing and real payments stay off.

## If the account list gives you an error

In the [Journal](https://cawmmunity.tech/#journal/profile), open **How sign-in works**. If the account picker shows `chatgpt_account_missing`, try **Use another account** if offered. Use your usual sign-in method and choose the same account again. You can leave the saved entry in place. Choose **Continue with Google** only if that is how you normally sign in. Keep your security key enabled. Share support identifiers privately with [OpenAI Support](https://help.openai.com/) only.

[One reader on Windows](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8208458622) reported success with that route. The guidance follows [OpenAI’s sign-in instructions](https://help.openai.com/en/articles/7426629-why-cant-i-log-in-to-chatgpt). The report does not establish the cause of the Mac Safari failure. The same reader [confirmed the earlier quote and read-state corrections](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8224786933). Thanks for checking the actual site.

## Publication

Both sites remain public. [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/71f3f5b0032f6cc4dd4fbbd37a20a7c789db034a/sites/common-room/first-light) · [Results](reading-1749.json) · [Previous release](READING-1748.md)

| Page | Published UTC | Version | Worker bytes | Bytes left under 32 MiB | Rollback |
| --- | --- | ---: | ---: | ---: | ---: |
| [Guide](https://cawmmunity.codes/#changes) | 15:25:06 | 53 | 33,156,669 | 397,763 | 52 |
| [Journal](https://cawmmunity.tech/#journal) | 15:27:26 | 49 | 33,273,673 | 280,759 | 48 |

The guide passed before the Journal rollout. Both pages identify `71f3f5b0032f6cc4dd4fbbd37a20a7c789db034a` by its first ten characters. The Journal API, schema, data bindings and access settings stayed in place. No user records were exported or restored. These are new instructions for visitors. The account picker itself belongs to the sign-in provider.

The first preview failed to preserve language resources for already open 17.4.8 tabs. We caught it before publication. The corrected build stores the latest language files once. Fixed, verified edits reconstruct the two earlier formats. The initial tests also expected only two generations. The revised tests require the 17.4.7, 17.4.8 and 17.4.9 responses for each of 28 additional languages. Each of the 56 older files still matches its original digest on both domains. English travels with the page. Translations remain preliminary.

There is no new art in this release. All 837 embedded WebPs per site match the previous build byte for byte. [Roseglass and Northlight](ART-AND-QUOTES.md) retain eight local covers and 88 illustrations fetched as verified groups through the site. An unavailable group leaves a local cover. A separate mirror can serve the same files. The host still limits the size of the reader.

## What we checked

- **Local.** Node 24.22.3 passed all 88 tests with no skips. The paired reader exercised all 29 languages at 390 px, changed or absent language files, retry, sign-in notices and two fictional profiles. Copies, expired sessions and new tabs opened as guests. The two-profile writing checks ran against a local in-memory database only.
- **Interrupted returns.** In Edge, 12 local cases covered interruption before choosing an account, after choosing and on the way back. Half started from an earlier session. No personal feed was requested before confirmation. All 12 reached the fictional profile after approval and the guest view after sign-out. No case submitted a post. This exercise never contacted a real identity provider.
- **Public.** Signed out in Edge 159.0.4402.78, we checked release notes on both domains at 390 and 1440 px in English and Japanese, 820 px in Japanese and 360 px in Persian. On the Journal each visit checked the help, link back to the intended page and absence of member controls on both Profile and General discussion. Eight more visits across the domains covered switching language, reloading, Plain mode and frames. Phone and tablet rotation returned to the original layout. No public writes.
- **Reading a Japanese reply.** In a fresh guest view at 390 and 1440 px, English translation opened on request, the Japanese original could be restored, and translation returned on reload. Each session retrieved four language files. Neither the comment nor account details appear in the evidence. A working control cannot establish the translation’s accuracy.
- **Delivery.** All 98 checked guide assets, 99 Journal assets and 96 gallery images on each domain matched. This includes all 84 language files per site. The Journal has one additional local translation script. Both legacy peer links and both www roots returned the correct 308 redirects. Each homepage and www redirect sent HSTS with a one-day lifetime. Google Public DNS and Cloudflare each marked the DS, DNSKEY and A answers authenticated for both domains. The [Google](https://developers.google.com/speed/public-dns/docs/doh/json) and [Cloudflare](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/) checks rely on each resolver’s validation.
- **HTML difference.** Both public pages contained one extra inline script with [JavaScript detection markers](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/). Edge blocked inline execution. With only that tag excluded from an offline comparison, each homepage matched its built digest. [The comparison](compare-1749.mjs) checks for remaining differences without running the returned page. The markers cannot prove who added the tag or that its contents are safe. Keep the existing script policy.

Live sign-in using unrelated accounts, a real security key, physical Mac or iPhone Safari and Android still require separate consenting tests. Do not post screenshots of account pickers, support numbers or session data.

## Reproduce

From this directory at the evidence revision, use the [pinned 17.3 inputs](../inputs/README.md) and the [paired builder instructions](ART-AND-QUOTES.md). The comparison file was added after release. It does not ship to visitors. Set `CAW_BEFORE` to the absolute baseline pair, `PAIR` to a new absolute output path and configure local Playwright and Edge with `CAW_PLAYWRIGHT` and `CAW_BROWSER`. Use fresh result names. The public commands check what is live at run time and will flag a later version.

~~~sh
node build.mjs "$CAW_BEFORE" "$PAIR" 71f3f5b0032f6cc4dd4fbbd37a20a7c789db034a 2026-12-30
export CAW_TECH="$PAIR/cawmmunity.tech"
node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node sign-in-return.mjs "$PAIR" chromium
node journey.mjs local "$PAIR" local-help chromium help
node journey.mjs local "$PAIR" local-reader chromium
for site in codes tech
do
  node public-files.mjs "$site" "$PAIR" "$site-files.json"
  node journey.mjs "$site" "$PAIR" "$site-help" chromium help
  node journey.mjs "$site" "$PAIR" "$site-reader" chromium
done
node compare-1749.mjs "$PAIR"
node journey.mjs tech "$PAIR" translation-phone chromium read-reply 390 13 14
node journey.mjs tech "$PAIR" translation-desktop chromium read-reply 1440 13 14
~~~

The example reply can change or be withdrawn. Do not copy its text into a failure report. If rollback becomes necessary, use the versions above in the same projects with their existing audiences and bindings. Preserve the live Journal database. Recheck guest access and the corresponding release files after rollback.
