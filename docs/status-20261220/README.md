# DNSSEC and delivery checks on 20 December 2026 UTC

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
    dig "@$r" +dnssec "$d" A
    dig "@$r" +dnssec "www.$d" CNAME
    dig "@$r" +dnssec "www.$d" A
  done
  curl -sSI "https://$d/"
  curl -sSI "https://www.$d/"
done
```

DNSSEC authenticates DNS records under the selected trust path. These results do not authenticate deployed JavaScript, the safety of the login flow, a blockchain checkpoint or the identity of an archive operator.
