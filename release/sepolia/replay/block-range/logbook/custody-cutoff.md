# Did a fallback still answer?

A witness can now test the **specific local routes declared before shutdown**. This adds observations to the [ordinary](custody-witness.md) and [split](custody-dual.md) procedures. Each holder can still restore alone, even if every other participant disappears.

| Moment | What the witness tests |
| --- | --- |
| After lock, before arm | Each service answers on the agreed local port with the local chain ID and expected tip at height 12 or 170. |
| After arm and actual isolation, before recording stopped | Each declared port refuses a connection. Even one remaining listener stops the exercise. |
| After issuing the challenge, before recording review | All declared ports refuse a second time. No HTTP data is sent in either refusal check. |

**Limits.** The active check compares the reported tip with a separately obtained reference. It does not verify the full header. Run the [outside reference check](custody-reference.md) and both full recoveries. A dishonest service can echo a known identifier. A listener can reappear between samples. A local firewall, a stopped tunnel or a changed namespace can cause a local refusal while a remote machine is still online. Keep the same observer environment and independent controls throughout. An outside person still needs to witness actual loss of access, including files, caches and any services outside this list. No script proves separate custody or the absence of a builder.

## Witness setup

Use Python 3.10+ on Linux and the same checkout as the two holders. Select only your authorized local test services. No discovery, credentials, arbitrary addresses, public calls, writes to providers or username queries are supported. The Python reader uses the literal IPv4 loopback address. It accepts JSON with a length or chunked encoding, up to 64 KiB per answer.

1. Carry out the [holder restart checks](custody-window.md). Retain all four pins independently and collect the four clock records privately. Use an empty, persistent private witness directory `LOG` (mode 0700). Set `umask 077` and `set -C`. Keep trusted notes and pins outside that directory. Disable history and command tracing. Never run shell text from an archive or another participant.
2. Prepare your own private plan. Use exactly these fields. Choose one primary port and list every local fallback in order, without duplicates, up to eight. Only use ports you have independently checked. If you cannot identify the routes, leave the comparison incomplete. The error is your conservative UTC uncertainty in milliseconds for each observation, including resolution. The numbers below are examples.

~~~json
{
  "schema": "caw/cutoff-plan/1",
  "revision": "<40 lowercase hex>",
  "kind": "trial-paths",
  "round": "<fresh agreed round>",
  "reference": "<independent fingerprint>",
  "tip": "<0x-prefixed end hash>",
  "binding": "<independently checked ordered program binding>",
  "a": "<A offer>",
  "b": "<B offer>",
  "ports": [18545, 28545],
  "error": 1000
}
~~~

Use the matching `tip` and `binding` from the private **match** result. Verify the fingerprint came by a channel outside both archives. The plan reconstructs the reference and witness context independently. For `split-canonical`, supply A and B's respective seals instead of offers. `example-paths` requires practice mode. The other two profiles require an actual observed exercise. The older retained-zero format is ineligible.

## Run in order

Work in the logbook directory. The uppercase variables are independently retained values, including the digests from the ordinary witness steps. Each command below is a separate step. Ensure the previous uncertainty interval has ended before each reading and before the next witness event. Keep each new pin somewhere separate **before** advancing. If a stage fails, keep the failure and arrange a new round. Do not adjust the clock or discard a still-working fallback.

~~~bash
cutoff() {
  local event=$1
  shift
  python3 -I -B custody-cutoff.py "$event" "$LOG" "$@"
}
# Before witness lock. Save the new plan digest independently.
PLAN=$(cutoff plan < "$PRIVATE_PLAN" | field pin)
# After normal lock, with every service still active.
UP=$(cutoff available "$PLAN" "$LOCK" | field pin)
# Arm. Observe actual isolation of all routes. Only now run this.
DOWN=$(cutoff closed "$PLAN" "$LOCK" "$ARM" "$UP" | field pin)
# Record stopped. Both holders recover alone. Issue the fresh challenge.
AGAIN=$(cutoff recheck "$PLAN" "$LOCK" "$ARM" "$STOP" "$ISSUED" "$UP" "$DOWN" | field pin)
# Obtain and compare the two private reports. Record review and audit.
~~~

The `field` helper comes from the [private setup](custody-intake.md#start-in-private). The witness keeps the same `LOG` for both commands and the JavaScript witness. Only after both recoveries, transfer the four earlier readings to that directory as separate owner-only files named `a-before.json`, `a-after.json`, `b-before.json`, `b-after.json`. Check the original witness audit first. The final read works disconnected.

~~~bash
cutoff review "$PLAN" "$LOCK" "$ARM" "$STOP" "$ISSUED" "$FINAL" \
  "$UP" "$DOWN" "$AGAIN" "$A0" "$A1" "$B0" "$B1"
~~~

This compares 13 independently recorded digests, checks the five witness events and both boot intervals, and rejects even touching clock ranges. A timeout, connection reset, listener with an unexpected reply or different history cannot count as a refusal. Report the revision, method, role limitations, number of routes, counts and first failed stage only. Keep all files, ports, exact times, pins, local names and challenges private.

## Reproduction

~~~bash
unshare -rn -- bash -ec 'ip link set lo up; python3 -I -B custody-cutoff.test.py -v'
~~~

The seven portable checks use two throwaway HTTP listeners and invented records. They covered a surviving fallback, both closed, changed tip, reset and timeout, both reader profiles, changing each of 13 digests and overlapping times. The Python routines also checked the public height-12 header through the project's Node sample service. These checks ran in memory on Windows with Python 3.12.6 and Node 24.22.3. The Windows run did not exercise the new Linux file handling end to end. The [previous Linux guest restart](custody-window.local.json) was a separate one-operator run. Neither exercise is independent custody.
