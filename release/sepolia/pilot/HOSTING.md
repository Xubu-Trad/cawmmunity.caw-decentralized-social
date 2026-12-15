# The Journal, the guide and the future testnet

## What visitors actually reach

Observation on 15 December 2026 at 00:58 UTC (14 December in New York). Both existing Sites projects reported public access, active status and Cloudflare hosting. The public HTTPS responses were readable without sign-in. The two titles and HTML digests differed, as expected. Neither home page served the proposed language buttons. A new language build, a public Ledger and a testnet hostname are **unpublished**.

| Host | Result | Site or destination | Certificate valid through (UTC) |
| --- | --- | --- | --- |
| [cawmmunity.tech](https://cawmmunity.tech/) | 200 | Community Journal, project version 11 | 10 Feb 2027 14:30:57 |
| [www.cawmmunity.tech](https://www.cawmmunity.tech/) | 308 | https://cawmmunity.tech/ | 10 Feb 2027 14:53:54 |
| [cawmmunity.codes](https://cawmmunity.codes/) | 200 | Developer guide, project version 14 | 10 Feb 2027 14:29:01 |
| [www.cawmmunity.codes](https://www.cawmmunity.codes/) | 308 | https://cawmmunity.codes/ | 10 Feb 2027 14:52:21 |

The sampled redirects retained `?review=entry`. The certificate issuer observed was Google Trust Services. HTML SHA-256 at the time of the check

- Journal · `245f570e1c3faebed4e4a927ce39408aef6a9d54ce621b321b88505fe135eaf0`
- Guide · `0da46a6605f4fef057cd08e9fbcae957139b0a722d6cbbcf6eabbee0e51a34e1`

Public DNS observations for both domains

| Record | Observed value | Action |
| --- | --- | --- |
| Delegation | `dns1.registrar-servers.com.` and `dns2.registrar-servers.com.` | Keep Namecheap ownership and current DNS |
| `@` A | `162.159.143.30` and `172.66.3.26` | Keep both |
| `@` AAAA or CNAME | No direct answer | No addition |
| `www` CNAME | `custom-domains.chatgpt.site.` | Keep. The alias resolves to IPv4 and IPv6. |
| TXT | Existing service verification on apex and www labels, forwarding SPF | Keep existing values. No new challenge issued. |
| DS and DNSKEY | No records in the sampled responses | A validated DNSSEC chain is unconfirmed. Verify with registrar and operator. |

These are point-in-time observations. The owner copy holds the full public record inventory and project references. Provider status, a certificate and a familiar domain are not independent protocol evidence.

## Testnet host, pending an approved project

`testnet.cawmmunity.tech` and the prospective verification label returned NXDOMAIN. There is **no DNS change to make now**. The existing two sites are not approved targets for a signing client. No new domain, transfer, purchase or change of nameservers is necessary.

| Field | Status |
| --- | --- |
| Expected endpoint | `https://testnet.cawmmunity.tech/` |
| Zone and relative host | `cawmmunity.tech` · `testnet` |
| Type, exact target, challenge value | **BLOCKED** until a separate owner-approved hosting project issues its instructions. Do not copy a www target, A record or TXT value from the older projects. |
| TTL | Use the issued value or the registrar's Automatic setting when the service specifies none. No live TTL exists for this record. |
| Verification | Add only the exact routing record and any new challenge at the exact label in the approved project after authorization. Check authoritative and recursive answers, issuer, hostname, chain and HTTPS from a signed-out client. Confirm artifact hashes and that the preview still cannot sign. |
| Impact and reversal | Intended to affect the new host only. Save the previous zone view and approval. Remove just the newly approved records and detach the new host if verification fails. Account for resolver caches. Recheck both existing domains, mail and redirects. |

Use separate storage, origin, deployment credentials and policies. Do not send a parent-domain login cookie to a signing origin. Inspect production cookie scope, gateway behavior, service workers, content policies and external requests before enabling even a reviewed preview. A subdomain is a different origin but shares a registrable domain. Separate browser profiles can offer additional isolation.

## Preserve the Journal

The [current site build](../../../sites/README.md#hosting-and-recovery) generates the static trees. The [worker](../../../sites/build-worker.mjs) serves the [Journal API](../../../sites/flock-api.mjs) with platform-managed D1 binding `DB`, [schema migrations](../../../sites/drizzle/) and hosted identity. Keep the developer guide static. The repository does not contain a live `.openai/hosting.json` to certify the production binding. Metadata access did not establish gateway enforcement, database contents, a working backup, logs, retention, deployment ACLs or rollback success. Test identities and local SQL belong exclusively in tests.

Before a release, obtain an owner-controlled backup and restore it to isolated staging. Check existing posts, replies, image descriptions, follows, profile ownership, export, sign-out and deletion with consenting test profiles. Verify that only trusted dispatch can set the authenticated identity and that direct origin access cannot assign a user. Compare schema migrations with production. Never point an empty replacement database at the public Journal. Preserve both live versions and a known-good static inventory. Roll back the frontend separately, check database compatibility and preserve new writes. A restore over a live database requires a separate owner decision.

Publish neither site before the separate language reviews, security review, staging checks and explicit release approval. After any authorized release check both home pages and www redirects, the complete file inventory, language selection without a login, actual Apple devices, keyboard and reader behavior, session boundaries and the test-profile flow. A successful HTTP status alone is insufficient.

## Operating a copy

[The offline instructions](RUN.md#6-build-the-reading-sites-and-ledger) build the four-file read-only Ledger, recover it from the [CAR](https://ipld.io/specs/transport/car/carv1/) and compare the bytes with a separate Kubo reader. The archive uses a narrow [UnixFS](https://specs.ipfs.tech/unixfs/) layout. A [CID](https://docs.ipfs.tech/concepts/content-addressing/) identifies content. It guarantees neither author identity nor continued storage. There is no public upload, independent availability result or signature capability.

1. An independent operator should obtain the exact source and digest through a separate channel, build locally, verify every file and import the CAR into a new offline repository. Verify the recursive pin and all four bytestrings. Disconnect the original node and recover from the copy. No account or personal data belongs in it.
2. Until publication is approved, keep copies offline. If later authorized, require two independent operators to pin the same verified root, document their retention and test replacement from an empty machine with either operator unavailable. Test a local node first. Alternative gateways can supply CAR bytes, never the trusted root. Validate locally before serving. Use an isolated, dedicated origin. Never sign in an unverified gateway page.
3. A failure, timeout or CID mismatch means stop and retain the original files. Never fall back to a mutable alias as authorization. Local hosting is independent of the two domains. Existing Journal sign-in, profile database, search, image storage and moderation remain hosted.
4. Preserve the right to read and export. A future migration requires consent and independently verified new ownership. Map public records using stable source IDs, keep original attribution, provide opt-in proofs of both identities and test independent restore before routing writes. Never claim that an old profile or exported JSON proves NFT ownership. Never publish private profiles, messages, backups or recovery data in permanent storage.

### Information that can leave the browser

Public transactions and wallet addresses are linkable. A provider can observe the wallet queried, derived addresses, block range, request timing and IP. A relay sees signed intent and timing. Hosted authentication can associate actions with a site account. Local settings and minimal pending digests can also identify sessions on shared devices. Clearing local data cannot cancel an authorization or erase public history. Export and profile deletion apply to the hosted service and have limits for cached copies and backups. Check real retention with the service before claiming deletion everywhere. The reading build does not route posts or DMs to a translation service.

## Owner and independent participation

- **Before deployment**, verify a separately stored encrypted backup by successfully recovering it in an owner-controlled environment. Two independent physical locations are preferable. Report only whether recovery worked. Never share recovery data, filenames, location, passwords or unbroadcast transactions. This blocks deployment only.
- **Before DNS changes**, privately verify 2FA, recovery, privacy, registrar lock, renewal protection, ownership of both Sites projects and access to the intended isolated project. Confirm the nameservers and DNSSEC support. Do not edit DS or nameservers on this evidence alone. Share only a status or the intended public records. No credentials are needed for this review.
- **Before changing the sites**, seek fluent Japanese review, a separate bilingual financial and privacy check, Apple device and assistive technology results and a staging recovery result. No release approval is implied by a comment.
- **Before a pilot**, obtain independent financial, contract, wallet and execution review tied to the same source. Independently controlled checkpoint, archive and sponsor operators must document their scope. The three-person [public exercise](../review/acceptance.md) requires consenting participants and distinct test wallets after authorization. No collaborator is being asked to take control of funds or approve the entire protocol.
- No additional paid service is required for these local exercises. Independent hosting, audit, persistence or translation services remain unquoted. Use volunteer review and self-hosted copies where appropriate. Request a separate costed decision for a genuine gap. Nothing has been purchased.
