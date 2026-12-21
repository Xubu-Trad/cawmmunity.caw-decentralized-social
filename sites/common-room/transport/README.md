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

## Packaging alone

[ahdmesh's review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/99#issuecomment-7897888103) separated local package reproducibility from delivery. The optional flag below skips the response tests in all three generations. It keeps the [input checks](../inputs/README.md), prior build comparisons and expected builder and Worker hashes. Keep the ordinary command above for a full local check. No public requests run in either command.

Budget at least 600 MiB of free workspace per output in addition to the checkout, runtimes and any browser or test caches. Allow more on filesystems with larger allocation units. A run here produced 1,753 package files totaling 531,347,520 bytes. The reviewer measured roughly 511 MiB on disk. Use a fresh local directory on a volume with enough room.

```bash
set -eu
umask 077
r=sites/common-room/transport
w=$(mktemp -d)
node "$r/reproduce.mjs" "$w/packages" --package-only
```

To exercise the Workers separately with synthetic data, keep the same shell and use the packages you just built. Each report requires a new path. These commands need loopback for the local fixture. Use only reviewed, locally built packages.

```bash
old="$w/packages/reading172/pair"
new="$w/packages/pair"
node "$r/../asset-check.mjs" "$w/packages/reading172/reading171/pair"
node "$r/../asset-check.mjs" "$old"
node "$r/equivalence.mjs" "$old/cawmmunity.codes" "$old/cawmmunity.tech" \
  "$new/cawmmunity.codes" "$new/cawmmunity.tech" 86400 "$w/equivalence.json"
node "$r/check.mjs" local "$new/cawmmunity.codes" "$new/cawmmunity.tech" 86400 "$w/local.json"
```

On 21 December 2026 UTC, Node 24.20.0 rebuilt the packages without the three response test modules present. Another fresh build used the default command with those modules present. Every package path and byte matched across runs, excluding only the two response reports at the root of the full run. All 716 comparisons matched and 29 local responses passed. A missing output path, a misspelled flag or extra arguments must stop before creating a directory. These checks cover Reading 17.2 on Linux. They establish neither the current hosted version nor cross-platform output identity.

## What arrived in the HTML

In [six live samples](delivery.json), zero raw homepage bodies matched their release hash. Each had a single extra 1,114-byte inline loader immediately before the closing body tag. Separating it recovered the exact release bytes. The verifier checks the script shape, the response-bound request ID in both positions, the timestamp and the full normalized code digest. Unrecognized changes fail. Do not update the expected digest just to make a new observation pass.

The loader targets the same origin's `/cdn-cgi/challenge-platform/scripts/jsd/main.js`. The response markers and behavior agree with [Cloudflare JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/). In [six browser checks](policy.json) the existing script restriction was enforced and the challenge resource did not load. This does not attest the provider account or the code behind that URL. Keep the script policy intact. Recheck any new addition before relying on a hosted page.

The release preserves access, authentication, data bindings and all practice-only limits. No signing, spending or blockchain change. Restore the prior hosted versions if needed, Journal first and then guide. Removing the header alone does not immediately cancel an already cached policy. To retire HSTS early, serve max-age=0 over valid HTTPS on each affected host.

## DNSSEC verification

**[20 December 2026, 21:34 UTC](dns-authorities.json).** Each domain passed the direct chain check against three parent servers and two authoritative servers. The two sites had started signing before the parent DS records were visible. Recursive resolver caches can vary during that transition. This observation describes the signed records at that time. It cannot authenticate future website code or the owner of a publishing account.

The registry and recursive resolvers can temporarily disagree during activation. [The read-only DNS check](check-dns.py) verifies the public chain directly without needing the owner's login or any private keys.

Use an isolated Python environment with dnspython and its DNSSEC support, BIND dig and delv, a working system clock and current trust anchors. The test environment used Python 3.12, dnspython 2.8.0, cryptography 45.0.7 and BIND 9.18.39. Direct DNS queries to the registry servers and Namecheap must be permitted on the network. Use a new output file.

```bash
python3 -I -B sites/common-room/transport/check-dns.py dns-public.json
```

The check takes each parent's key set from a root-validated delv result. It verifies the signed DS records from three parent authorities against that key set, then compares those records with the registry's RDAP fingerprints. For both Namecheap servers it checks the zone key set against the registered digest, verifies its signatures, then verifies the signed apex A and www CNAME records. A matching RDAP fingerprint alone cannot pass. This checks the www alias in the CAW zone. HTTPS for its ultimate target is tested separately.

Exit 0 requires completed chains for both domains. Exit 2 means an authority has yet to return the expected DS. An error, changed provider or invalid signature gives a nonzero result. Treat all nonzero results as incomplete. For an independent view of cached answers, use `delv @1.1.1.1 cawmmunity.tech A` and `delv @8.8.8.8 cawmmunity.codes A`, then swap resolvers and repeat. Look for fully validated answers. Neither the check nor the evidence changes the DNS settings.
