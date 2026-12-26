# Keep the payer when the messenger disappears

What does a user pay if they get no reply and ask a different service to deliver the **same signed bytes**? [ahdmesh's R-04 comparison](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-7908183412) establishes the cost of a second *payer*. Here a new process carries the original 600 bytes. There is no new transaction, approval or payer. The test runs on the two existing synthetic packets. It cannot submit to a chain.

## Local evidence

| Situation | What the user can conclude before execution | After execution |
| --- | --- | --- |
| The first service refuses the request | Choose the other transport | One settlement |
| It takes the bytes and remains silent | Outcome unknown | In this case the replacement delivers once |
| It returns the expected hash without delivery | Outcome unknown | The replacement delivers once |
| It delivers and loses the reply | Outcome unknown | The earlier copy settles. The same bytes are rejected before a second receipt or charge. |
| A **different payer** sends the same action | A separate spending choice | A second transaction can revert and cost that payer 57,979 gas |

[Go test and transport](carrier_test.go) · [Python transport](carrier.py) · [Independent Prague check](carrier_check.py) · [Results](carrier.local.json)

The test rebuilds the eleven-transaction setup from the original [#7 archive](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-6676031726). It checks the cost review and pins the sender, hash and byte string. The first submitter persists the request before dispatch and exits without a completion record. The replacement has the original review and the reopened request. It cannot see whether the first service forwarded a copy. Only after the replacement runs does the test executor read the arrival records. Each service runs via pipes in a new process. Both transport orders, two possible original payers and four interruptions give **16 cases**.

Geth executes each delivered transaction. A second identical copy meets the consumed native nonce. The executor checks the exact error, absent receipt, full state root, both payers and application state. EELS separately executes both originals and duplicates, then compares the 16 outcomes. [A separate control](ROUTES.md) keeps the cost of the different-payer case visible. Never use an acknowledgement, local simulation or lack of a receipt as evidence of finalized inclusion or failure.

### What changes for the account?

The fixed action is `Independent E01-04-relay` from ID 1, epoch 0, action nonce 0, on local chain 31337. The first settlement consumes one native nonce, one application nonce and **166,077 gas** at 1,139,692,725 simulated wei per gas. Native cost is 189,276,748,689,825 wei. The identical second delivery costs zero. This is the behavior of a single execution history. There is no guarantee of delivery, reinstatement after a reorganization or sponsorship.

| Account | Change in synthetic CAW |
| --- | ---: |
| ID 1 | −5,000 |
| ID 2 | +1,666.666666666666666666 |
| ID 3 | +3,333.333333333333333333 |
| Residual | +0.000000000000000001 |

See [the original payer addresses, fee caps, owners, stakes, balance changes and action](outage.json). **ID 2 has the same owner as ID 1** in this historical fixture. Reproducing it does not select this exclusion or rounding rule for the funded ledger.

The old fixture uses an **exclusive** deadline. Both engines settled at 1,800,003,600, then reverted at 1,800,003,601 and one second later. Each forced expired submission spent 58,101 gas, or 66,217,287,015,225 simulated wei, without a post or application debit. The retry controller refuses to dispatch at or after this deadline. Other contracts can have different bounds. A retry can still arrive late. Never present it as cost-free.

## Reproduce offline

Use [the original public archives and pinned Go environment](README.md#reproduce-in-a-clean-checkout) and [the EELS environment](DIVERSITY.md). Do not run code from the archives. Work from a verified checkout with no credentials. Set `RELAY` to the absolute local path of #7 E-01, `WALLET` to #6 E-01 and `R04` to [the public gas table zip](https://github.com/user-attachments/files/36642708/CAWmmunity_Issue7_E01_R04_PUBLIC_EVIDENCE_CANDIDATE.zip). Use an ordinary Linux account with unprivileged namespaces. The following runs from the repository root in Bash.

~~~bash
set -euo pipefail
umask 077
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
export CAW_E01_FILE="$WALLET" CAW_CARRY_E01="$RELAY"
t=$(mktemp -d)
cd release/sepolia/replay/geth
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
tests=("$p"/{compare,opening,carrier}_test.go)
unshare -rn -- go vet -mod=readonly "${src[@]}" "${tests[@]}"
unshare -rn -- go test -mod=readonly -count=1 -v "${src[@]}" "${tests[@]}" > "$t/go"
cd "$p"
eels_read() {
  unshare -rn -- "$CAW_EELS_PYTHON" -I -B -c 'import runpy,sys
sys.path[:0]=[sys.argv[1],sys.argv[2]]
sys.argv=sys.argv[3:]
runpy.run_path(sys.argv[0],run_name="__main__")' "$CAW_EELS_SOURCE/src" "$PWD" "$@"
}
eels_read carrier_check.py "$RELAY" "$t/go" > "$t/result"
cmp "$t/result" carrier.local.json
eels_read prague_read.py "$WALLET" "$RELAY" > "$t/replay"
unshare -rn -- python3 -I -B r04.py "$RELAY" "$R04" "$t/replay"
eels_read carrier_test.py "$RELAY" "$R04" "$t/replay" "$t/go"
~~~

[r04.py](r04.py) pins both zip files, checks the outside manifest, preserves ordering across rollback and compares each of the 38 rows with the recorded receipts and selected EELS fields. Fifteen setup or case transactions and 23 mined post attempts are included. The three unmined submissions are excluded. The 304 comparison groups are the contributor's report. The table alone cannot independently establish the definitions or all contents of those groups. [Negative checks](carrier_test.py) alter row order, each gas value, identity, costs, recipients, duplicates, transport coverage and time.

[Wallet change checks](WALLET-DELIVERY.md) now compare the reviewed authority and the fresh state before considering a retry. The same wallet address can point at different code or at a second target with identical code. Every result still requires a fresh check or another review.

## What would close the question?

These tests share one custodian and a controlled chain state. They use a private local journal and a synthetic crash after persistence. They cannot establish two real operators, power-loss durability, independent availability, canonical inclusion, reorganization behavior, willingness to pay gas or community agreement. A live protocol would also need independently verified receipt and account state, a fresh authority and fee review, and a way to wait or stop without automatically choosing another payer. [Wallet opening state](METERING.md) is still incomplete. No public sending path is enabled.
