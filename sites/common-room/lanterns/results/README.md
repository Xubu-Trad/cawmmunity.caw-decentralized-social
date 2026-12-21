# Reading 17.3 on the public sites

[The Old King on the guide](https://cawmmunity.codes/?theme=king) · [Red Herring on the Journal site](https://cawmmunity.tech/?theme=herring) · [Boards](https://cawmmunity.tech/#boards)

Both deployments succeeded with their existing public audiences. The [build source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/54cef3a836741f0147a3e4913348fc06e13038d3/sites/common-room) is `54cef3a836741f0147a3e4913348fc06e13038d3`. The revision in the page is the public build input. The two project revisions below identify the saved source on the host. Times are UTC, 20 December 2026.

| Site | Hosted version | Published | Private project revision | Restore version |
| --- | ---: | --- | --- | ---: |
| cawmmunity.codes | 42 | 23:51:59 | `9817f2c9051e876709e0130291dc4890116a4e0d` | 41 |
| cawmmunity.tech | 39 | 23:56:12 | `ab7bcdc733cba09db82efd84f4039bbbb487bf5a` | 38 |

The [packaging check](stage.json) compared the workers with the public [release manifest](build.json). The API, Journal database migrations, build script and hosting manifest stayed unchanged. If reversal is necessary, restore the prior saved project versions with the same audience and bindings. Do not replace or reset the database. No protocol deployment, wallet connection or real payment took place.

## What was checked

* [17 themes by 48 locations](illustrations.json). The [decoded image check](pixels.json) found 816 different RGB images and no identical encoded plates. These are the same library on both sites. A preview of a given location uses that location's art. This comparison cannot establish visual uniqueness by itself.
* [Local run](local.json). All 29 Board topics in every theme passed in phone-sized WebKit and tablet-sized Chromium. Desktop Firefox exercised every theme and sample destinations. This included artwork changes, theme persistence, cross-links, motion controls, reduced motion and rotation. The practice and topic suites passed 37 of 37.
* Signed out on [cawmmunity.tech](tech.json) and [cawmmunity.codes](codes.json), each in WebKit 390×844 Japanese, Chromium 820×1180 English and Firefox 1440×900 English. Each checked all 17 theme choices. The Journal run covered 36 destination checks and three motion checks per browser. The guide covered 19 and one. These are browser viewports, not physical Safari or Android tests. No account data was entered and no posts were written. Screenshot filenames in the results identify local captures. Only the selected anonymous views below are included.
* The [first guest run](initial-guest.json) stopped because the test prevented the browser from loading public JPEG portraits already present on real posts. The empty local fixture did not contain those images. The reader already allowed these public images. We corrected [the test](../journey.py) to accept only same-site GET image requests on the numeric, versioned portrait path. It still rejects context headers, authorization headers, writes and sign-in actions. All three Journal checks then passed with the same deployed files.
* [HTTPS and redirects](transport.json) passed 15 checks. [Both signed-out visits](guest.json) confirmed the release marker and the one-day HTTPS policy. [Delivery checks](delivery.json) compared all JavaScript and CSS assets, 68 main illustrations, paired links and one example of every other destination against the build. All 71 guide files and 147 community files checked matched their SHA-256 values. The six raw homepage samples each had the previously documented 1,114-byte Cloudflare loader. The page matched after separating it and the browser policy continued to exclude inline scripts. This checks the loader pattern and response metadata. It does not authenticate the provider, fetch the loader target or guarantee future content.

## Live views

| Desktop guide | Tablet Boards | Phone theme picker |
| --- | --- | --- |
| [![The Old King](codes-firefox-king.jpg)](codes-firefox-king.jpg) | [![Red Herring on the Boards](tech-chromium-boards.jpg)](tech-chromium-boards.jpg) | [![More themes in Japanese](tech-webkit-more.jpg)](tech-webkit-more.jpg) |

## Repeat the public comparison

Rebuild the pair using [the recorded revision and instructions](../README.md#reproduction). Keep the local release hashes separately. Run the delivery comparison once with a new output path. It reads public static resources serially and saves hashes. It does not follow redirects or use a session.

```bash
python3 -B "$g/delivery.py" "$CAW_PAIR" "$w/edge-check.json"
python3 -B "$g/journey.py" "$CAW_PAIR" "$w/public-guide" codes
python3 -B "$g/journey.py" "$CAW_PAIR" "$w/public-community" tech
```

If the live version changes, compare it with the corresponding reviewed manifest. Never update the expected hash to accept unexplained changes.
