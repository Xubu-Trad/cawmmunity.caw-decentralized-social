# Reading 17.2 · HTTPS release

20 December 2026 UTC. The [guide](https://cawmmunity.codes/) and [Journal](https://cawmmunity.tech/) now ask browsers to remember HTTPS for one day on each of their own hostnames. The visible release still says Reading 17.2. All 346 public files stayed byte-identical. The transport change lives in the server build.

| Domain | Version | UTC | Hosted source | Earlier version |
|---|---:|---|---|---:|
| cawmmunity.codes | 41 | 21:15:43 | `41759af687edea6c76ac4b1e4843555882d12093` | 40 |
| cawmmunity.tech | 38 | 21:16:14 | `8a6c433c1f86b874e1ce854c708600b8f1d79a08` | 37 |

## What changed

[The build step](reproduce.mjs) wraps the existing response handler. It sets `Strict-Transport-Security: max-age=86400` on HTTPS for the exact apex and www of the respective site, including redirects, errors and public API responses. A short initial lifetime limits the impact of a future certificate problem. No preload or subdomain inheritance. A browser learns the policy only through a valid HTTPS response. See [MDN on HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security).

The old public build remains reproducible separately. Under [the Linux build setup](../inputs/README.md), use a clean checkout with LF line endings. The first command below recreates both old and new packages from public inputs, with placeholder hosting metadata. It checks the worker hashes [before and after](verified-package.json). Do not deploy those placeholders. The comparison requires Node 24 and a fresh directory.

```bash
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room/transport
node "$r/reproduce.mjs" "$w/trial"
# Optional signed-out checks of the public sites
node "$r/check.mjs" live both 86400 "$w/https.json"
python3 -I -B "$r/check-delivery.py" "$w/markup.json"
# With Python Playwright and its WebKit and Firefox browser engines
python3 -B "$r/guest.py" 86400 "$w/guest.json"
```

The local run compares 716 responses across two builds. It also checks 29 responses with a fictional identity and local database stub where needed. No production identity is used. In [15 public reads](live.json), both sites and redirects delivered the policy. In [fresh phone-sized WebKit and desktop Firefox profiles](browser.json), 118 observed responses carried the header. The Journal showed only guest controls. Two physical devices and separate real accounts remain a separate test.

## What arrived in the HTML

In [six live samples](delivery.json), zero raw homepage bodies matched their release hash. Each had a single extra 1,114-byte inline loader immediately before the closing body tag. Separating it recovered the exact release bytes. The verifier checks the script shape, the response-bound request ID in both positions, the timestamp and the full normalized code digest. Unrecognized changes fail. Do not update the expected digest just to make a new observation pass.

The loader targets the same origin's `/cdn-cgi/challenge-platform/scripts/jsd/main.js`. The response markers and behavior agree with [Cloudflare JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/). In [six browser checks](policy.json) the existing script restriction was enforced and the challenge resource did not load. This does not attest the provider account or the code behind that URL. Keep the script policy intact. Recheck any new addition before relying on a hosted page.

The release preserves access, authentication, data bindings and all practice-only limits. No signing, spending or blockchain change. Restore the prior hosted versions if needed, Journal first and then guide. Removing the header alone does not immediately cancel an already cached policy. To retire HSTS early, serve max-age=0 over valid HTTPS on each affected host.
