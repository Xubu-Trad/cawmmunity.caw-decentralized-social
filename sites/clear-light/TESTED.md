# Account access and full-screen frame · 20 December 2026

**Local release candidate.** The tested website source is [7bb0e68d98](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/7bb0e68d9815c4b6fa3bcd72a30b20ee5ce255c9/sites/clear-light). For publication and subsequent signed-out tests see [Reading 16.3 live](PUBLIC-163.md). The two public sites have different roles. The Journal handles accounts and the developer guide provides public information. No production account, wallet or database was used in these trials.

[Reproduction steps](START.md) · [Counts and file digests](evidence/start.json) · [Published sign-in behavior](HOSTED.md)

## What happens on a shared link?

A person can leave their profile open, send its address to a second browser and keep editing. The recipient should see a public page and an invitation to sign in. A working host session by itself must never open the editor. Pressing **Continue in this tab** after returning from the provider opens that tab only. The tests used the real website bundle and a local provider with fictional visitors.

| Situation | Observed locally |
| --- | --- |
| A phone-sized window remains signed in as a second browser opens the same URL | WebKit paired first with Chromium, then with Firefox. All 13 checks in each pairing passed. The second browser started as a guest. Each browser confirmed its own account. |
| New tab, opener, reload, separate regular profile and private window | All six new-window checks and 11 separate-profile checks passed. Signing out of one profile left the other confirmed profile intact, including when the same fictional person had signed in separately in both. |
| Host identity changes while typing | Both the presence check and the stale profile form returned 409 before registration. No stale write was accepted. The unchanged account returned 200. |
| Interrupted or expired return | All 15 API and clock tests passed. Of 75 browser clock scenarios, the 57 cases requiring a refusal stayed public and the 18 valid confirmations entered exactly once. |
| Post with media on a private test database | Chrome and Edge each passed 19 checks covering draft and attachment retention, attribution, controls for guests, GIFs and manual audio and video playback. |

### Results that need context

All three browser engines completed 34 account checks each on the pinned release. **One WebKit confirmation was refused after 13 checks.** No entry request had been sent. The test exercised the visible restart option, repeated the provider visit and confirmed again. This run tested recovery and cannot count as a first-attempt pass. An earlier Reading 16.2 attempt stopped after 25 checks with a guest view. That attempt did not record a cause. A separate instrumented test observed a clock rollback. The earlier refusal cannot be attributed to that event with certainty.

### Leaving a signed-in page

The five-browser trial, including [Chrome and Edge](history.mjs), checked the outgoing page as well as the returning one. A listener ran after the site's own handlers during a genuine page departure. Only three yes-or-no observations about retention, controls and a fictional draft plus the event's trust flag crossed the navigation. In all five browsers the controls and the draft field had already disappeared. The [three-engine runner](history.py) also checked for a profile editor in the first display event on return.

All ten Back navigations reloaded the document. None restored a document from memory. All 34 API responses in this run were private and specified `no-store`. Chromium reported that policy among its [reasons for not restoring the document](https://developer.chrome.com/docs/web-platform/bfcache-notrestoredreasons). We kept it in place. The account tests separately exercise the restoration handlers with synthetic events. An actual restoration on a physical device remains untested.

## Reading and navigation

A delayed feed arrived on 36 visits across twelve themes in English, Japanese, Spanish and Persian. The complete title remained visible at the initial landing, and later arrivals respected manual scrolling. The 96 separate geometry checks included 39 after scrolling. Each measured one fixed frame around the visible screen with a five-pixel inset on all four sides. These measurements describe the tested viewports. Physical safe areas and Safari's moving browser bars still need device checks.

On both sites, 変更点 stayed visible in Japanese at 800 and 801 CSS pixels in Chromium, Firefox and WebKit. The lowest measured contrast among 3,151 sampled pixels was 8.05 to 1. No sample was below the 4.5 to 1 test threshold. See the [scope of the sampling method](LABEL.md).

## If the language file goes missing

An earlier rapid Forward and Back sequence canceled the language file in Firefox, leaving six errors on the outgoing page. Both destinations stayed public. The new dependency checks display a short recovery message and a manual Refresh action. Public reading resumes after a successful reload. Opening an account still requires a fresh sign-in.

We deliberately interrupted 78 visits on the local preview, 39 per site across all 29 languages. Fifteen included returns from the fictional provider. The recovery views made zero personal requests and sent no API requests before the manual refresh. In a separate set of 42 retry checks, 36 stayed public and six completed a fresh, confirmed trip. The preview and the stamped pair differed only in HTML version text. Each site's inventory contained 153 assets. The serving code, storage configuration and artwork were unchanged from Reading 16.1.

## What remains open

A second browser process on the same computer cannot establish how two unlinked physical devices behave with the real identity provider. No live transfer of an account has been reproduced or ruled out. No provider sessions were revoked by these tests.

Leave one consenting person signed in. On an unrelated device, open [the public profile route](https://cawmmunity.tech/#journal/profile) in a new private window without signing in. Check for **Sign in**, and stop if account controls appear. A separate second account can then confirm in its own tab. Verify that each sees only their own editor, that signing out in one browser leaves the other intact and that Back and Reload cannot reopen the first editor. Record only browser versions, page version and which controls were visible. Never send cookies, names, email addresses, account screenshots or sign-in links. Include physical iPhone and iPad Safari in this check.
