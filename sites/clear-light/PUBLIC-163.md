# Reading 16.3 · In Clear Light

Both public sites served [the same release source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/7bb0e68d9815c4b6fa3bcd72a30b20ee5ce255c9/sites/clear-light) on 20 December 2026. The guide went first. Phone and desktop visits to the updated guide succeeded before the Journal changed.

| Public website | Hosting version | Published UTC | Previous version | Hosting revision |
| --- | ---: | --- | ---: | --- |
| [cawmmunity.codes](https://cawmmunity.codes/) | 37 | 02:59:55 | 36 | `bac0295f855ad203f36fb51811169be40d1431ff` |
| [cawmmunity.tech](https://cawmmunity.tech/) | 34 | 03:01:20 | 33 | `dc3beabcb046b9f2354965cc94ad9f574071ba32` |

The [public check record](evidence/public-163.json) includes the release inventory digest, host revisions, worker digests, individual file checks, public access and certificate status. The existing projects, Journal data bindings and authentication provider were retained. This publication enabled no wallet or blockchain actions.

## What visitors can check

- Open the [Journal profile](https://cawmmunity.tech/#journal/profile) in a fresh browser. A guest should see a sign-in option. Account access requires an intentional visit to the provider and confirmation in that tab. A failed or interrupted check leaves a guest view with a retry option.
- Choose an illustrated theme. The frame surrounds the visible display and stays there while you scroll, rotate or change sections. The Journal banner no longer determines the frame height.
- Use the seal to switch destinations, change languages and return. The public guide links to the Journal. It handles no personal account.

## What we observed

The two sites passed 18 signed-out browser visits across Chrome, Edge, Firefox and WebKit at phone, tablet and desktop sizes. All 33 guest checks kept personal controls hidden. The 128 frame measurements were within 5.0–5.1 CSS pixels of the visible edges. There were 32 additional resize checks with Xubu and Moonlit Vale, and 12 navigation round trips in Japanese and Persian.

On each host ten changed static files matched the build exactly. The homepage matched except for an added 1,114-byte hosting challenge script. The check compares the original bytes on both sides of that insertion. The two reciprocal shortcuts and both www names returned HTTP 308 to the expected sites.

## Recheck the hosted pair

Use the original 16.3 release directory with `release.json` and `preview/`. Set `pair` to that directory, `s` to this directory and `out` to a new, empty private results directory. Install the Playwright browsers for the local runners. These are observations of a particular release. The pinned check is supposed to fail once those files change.

```sh
for domain in cawmmunity.codes cawmmunity.tech; do
  node "$s/served-163.mjs" "$pair" "$domain" "$out/$domain.json"
done
node "$s/public-read.mjs" "$pair" "$out/chrome" chrome iphoneSize msedge ipadSize android
node "$s/first-visit.mjs" "$pair" "$out/regular"
python3 "$s/public-visitor.py" "$pair" "$out/guests" phone tablet landscape desktop
node "$s/orientation.mjs" "$pair" "$out/rotate" xubu vale
node "$s/paired-links.mjs" "$pair" "$out/routes.json" chrome msedge
```

## Open sign-in investigation

Screen sizes were emulated. The [two-browser account and sign-out trials](TESTED.md) used separate simulated identities locally. One WebKit run needed a retry after refusing confirmation before entry. No production sign-in, physical iOS Safari test, provider session revocation or two-device account test was performed. **Cross-device isolation with real accounts remains unconfirmed.** The linked trials include the minimal follow-up and stop conditions.
