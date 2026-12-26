# DNSSEC and delivery checks for both public sites

## Recheck after Reading 17.3 on 21 December 2026 UTC

Both domains still have valid DNSSEC delegations. At 00:19:52 UTC the [authoritative recheck](after-release/signed.json) validated the same key tags, three parent responses for each domain and signed A and CNAME records at both authoritative servers. The verification compared registry information, DS and DNSKEY with the signed records.

In the [00:19:03 to 00:19:06 UTC sample](after-release/began.txt) the [three resolvers](after-release/recursive.txt) returned authenticated data for all 18 direct questions about the delegations, apex addresses and www aliases. In all six www address queries the resolver followed the alias to `custom-domains.chatgpt.site.` and did not set AD. The last result cannot establish end-to-end authenticated address resolution through the provider. It does not mean the domain's signed alias failed. An AD flag alone is a resolver report. Verify from another network as shown below.

[The post-release HTTPS checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/sites/common-room/lanterns/results/README.md) retained the one-day HSTS policy, HTTPS responses and permanent redirects. No DNS records, signing keys or permissions changed during this check.

## Earlier checks on 20 December 2026 UTC

At 22:13 UTC the registry and parent answers matched the signing keys at both authoritative Namecheap nameservers. The [machine-readable result](authority.json) includes the three parent responders checked per domain, both authoritative servers and the signed record types. The [checker source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/b64f34976d8ab6946eddc12f3bf2b38cf8a44e03/sites/common-room/transport/check-dns.py) uses delv for the parent keys and verifies the delegation, DNSKEY and RRsets.

| Domain | DS key tag | Apex A | Direct www CNAME | HTTPS apex / www |
| --- | ---: | --- | --- | --- |
| cawmmunity.tech | 40589 | authenticated | authenticated | 200 / 308 to apex |
| cawmmunity.codes | 61088 | authenticated | authenticated | 200 / 308 to apex |

Google, Cloudflare and Quad9 returned the authenticated-data flag for the [apex A records](answers.txt) and, in the separate 22:25 UTC checks, the [direct CNAME answers](aliases.txt). Both aliases point to `custom-domains.chatgpt.site.` Requesting **A** for a www address follows the alias into another zone. Those combined answers lacked the authenticated-data flag. We could validate the aliases themselves, but cannot call the entire downstream path authenticated. The [HTTPS headers](https.txt) returned a one-day HSTS policy on all four hosts. No configuration was changed.

To recheck from another network, use a local validating resolver and compare its output against more than one recursive service. The AD flag reflects what the contacted resolver reports. Resolve the record types separately.

```bash
for d in cawmmunity.tech cawmmunity.codes; do
  delv "$d" DS
  delv "$d" A
  delv "www.$d" CNAME
  for r in 1.1.1.1 8.8.8.8 9.9.9.9; do
    dig "@$r" +dnssec "$d" DS
    dig "@$r" +dnssec "$d" A
    dig "@$r" +dnssec "www.$d" CNAME
    dig "@$r" +dnssec "www.$d" A
  done
  curl -sSI "https://$d/"
  curl -sSI "https://www.$d/"
done
```

DNSSEC authenticates DNS records under the selected trust path. These results do not authenticate deployed JavaScript, the safety of the login flow, a blockchain checkpoint or the identity of an archive operator.
