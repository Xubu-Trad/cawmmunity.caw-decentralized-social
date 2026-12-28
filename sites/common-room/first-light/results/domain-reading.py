"""Read-only public DNS comparison. Run on Linux with BIND delv and dig.
Use currently trusted root anchors. No registrar account, keys or site cookies.
Print only complete public answers or short failure categories. Each resolver
can observe queries. A resolver address does not establish separate custody.
"""
from datetime import datetime, timezone
import ipaddress
import json
import re
from subprocess import run, STDOUT, PIPE, SubprocessError

NAMES = ('cawmmunity.codes.', 'cawmmunity.tech.')
SERVERS = ('1.1.1.1', '8.8.8.8', '9.9.9.9')
EXPECTED = 'custom-domains.chatgpt.site.'


def utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def lookup(host, record, resolver):
    result = run(['delv', '@' + resolver, host, record],
                 capture_output=True, text=True, timeout=30, check=True)
    mode = None
    for line in result.stdout.splitlines():
        if line.strip() in ('; fully validated', '; unsigned answer'):
            mode = line.strip()[2:]
        elif line.startswith(';'):
            mode = None
        else:
            r = line.split()
            if len(r) >= 5 and r[2] == 'IN':
                yield (r[0].lower(), r[3], r[4:], mode)


def validate(host, record, resolver):
    wanted = []
    for name, kind, fields, flag in lookup(host, record, resolver):
        if name == host and kind == record:
            if flag != 'fully validated':
                raise ValueError('no full validation')
            wanted.append(fields)
    if not wanted:
        raise ValueError('missing record')
    if record == 'DS':
        values = [' '.join(r[:3] + [''.join(r[3:]).upper()]) for r in wanted]
        if not all(re.fullmatch(r'\d+ \d+ \d+ [A-F0-9]+', v) for v in values):
            raise ValueError('DS format')
    elif record == 'A':
        values = [str(ipaddress.IPv4Address(r[0])) for r in wanted]
    else:
        values = [r[0].lower() for r in wanted]
        if values != [EXPECTED]:
            raise ValueError('review alias target')
    return sorted(values)


def provider_status(host, resolver):
    statuses = []
    alias = False
    for name, kind, fields, mode in lookup(host, 'A', resolver):
        if name == host and kind == 'CNAME':
            if fields != [EXPECTED] or mode != 'fully validated':
                raise ValueError('alias changed')
            alias = True
        if name == EXPECTED and kind == 'A':
            ipaddress.IPv4Address(fields[0])
            statuses.append(mode)
    if not alias or not statuses or len(set(statuses)) != 1 or not statuses[0]:
        raise ValueError('review response')
    return statuses[0]


def address_flag(host, resolver):
    output = run(['dig', '@' + resolver, host, 'A', '+dnssec', '+tries=2',
                  '+timeout=6', '+noall', '+comments', '+answer'],
                 capture_output=True, text=True, timeout=18, check=True).stdout
    flags = re.search(r'^;; flags: ([^;]+);', output, re.M)
    if 'status: NOERROR,' not in output or not flags:
        raise ValueError('response code')
    answers = [r.split() for r in output.splitlines() if r and not r.startswith(';')]
    if not any(len(r) == 5 and r[0] == host and r[2:] == ['IN', 'CNAME', EXPECTED]
               for r in answers) or not any(len(r) == 5 and r[0] == EXPECTED
               and r[2:4] == ['IN', 'A'] for r in answers):
        raise ValueError('review resolution path')
    return 'ad' in flags[1].split()


def observe():
    report = {'started': utc(), 'validator': run(['delv', '-v'], check=True,
              text=True, stdout=PIPE, stderr=STDOUT).stdout.strip(), 'observations': []}
    if not report['validator'].startswith('delv '):
        raise ValueError('validator version')
    for host in NAMES:
        for resolver in SERVERS:
            obs = {'name': host, 'resolver': resolver, 'validated': {}}
            for name, kind in [(host, 'DS'), (host, 'A'), ('www.' + host, 'CNAME')]:
                try:
                    obs['validated'][kind] = validate(name, kind, resolver)
                except (OSError, ValueError, SubprocessError) as e:
                    obs.setdefault('failures', {})[kind] = type(e).__name__
            try:
                obs['wwwAddressAD'] = address_flag('www.' + host, resolver)
                obs['providerAddress'] = provider_status('www.' + host, resolver)
            except (OSError, ValueError, SubprocessError) as e:
                obs.setdefault('failures', {})['wwwAddress'] = type(e).__name__
            report['observations'].append(obs)
    report['ended'] = utc()
    report['directValidated'] = sum(len(r['validated']) for r in report['observations'])
    report['complete'] = (report['directValidated'] == 18 and
                          not any(r.get('failures') for r in report['observations']))
    return report


if __name__ == '__main__':
    report = observe()
    print(json.dumps(report, indent=2))
    raise SystemExit(0 if report['complete'] else 1)
