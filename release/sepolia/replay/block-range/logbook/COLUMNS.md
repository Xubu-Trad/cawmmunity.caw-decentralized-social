# Recover when the history and state live in different places

Someone kept numbered blocks. A second archive kept receipts. A third has the final state but pruned earlier proofs. Can a holder still finish after all three have gone offline?

This [collector](column-intake.mjs) needs only one source at a time. It produces the ordinary five files understood by the [range reader](range.md). It can switch to a new service partway through any stage. No service has to run while a different role is working. No selector goes to any of them.

**Only terminal state is proved.** The reader reconstructs earlier changes from ordered receipts. For a storage observation on each side of a transfer, use [the two-height policy](TWO-PROOFS.md) or the [interval collector](SOURCES.md). Never switch evidence policies partway through an exercise. This optional path does not change the retained practice copies in [#73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73).

## Which role can I fill?

| Source | Needed before cutoff | Does not need |
| --- | --- | --- |
| Outside observer | Independent origin, roles, chosen terminal block, ancestry and all four program proofs. Authenticate the reference to each holder outside the data channel. | Selected name, posts or media |
| Header archive | Chain ID and numbered blocks with hash lists, down from the agreed end. | Receipts, accounts or storage |
| Receipt archive | Chain ID and all receipts at each nonempty height. With individual lookups, its own block and transaction hints for each such height. | Storage or the other source's transaction hints |
| Terminal state | Chain ID, four numbered program proofs and all required canonical storage proofs at the agreed hash. | Old state, block or receipt methods |
| Each holder | Private staging space and the reference **before** intake. Keep the completed files, seal and separate inputs before the observed outage. | Builder's database, browser, wallet or signing keys |
| Witness | Independent check of the reference, private custody, timing, isolation, both restores and differences | Names or public disclosure of the logs |

The data services can supply different portions of the same column. Splitting roles across ports says nothing about who controls them. Disclose shared operators, machines and upstream dependencies. Designate the witness and agree clock uncertainty, age limits and failure conditions before starting. [Volunteer for a new local trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).

## Holder procedure

Use a clean Linux account, Node 24.20, absolute private paths, LF checkout, no proxy, one writer, 0700 directories and 0600 files. Never expose a listener publicly. Work in this directory. Obtain N (5–4096), PARENT, ROLES, ROUND and REF following [the independent reference procedure](range.md#agree-the-inputs-before-the-outage). Check the latest agreed reference with the observer. A data provider can supply an internally consistent old branch. Its own reference cannot authenticate it.

The worked commands use 17 blocks. Use your actual agreed N. Each port below represents an already available, explicitly chosen local archive interface, never a URL from an archive. Set WORK to a fresh private path separate from the inputs. The last numeric height is inclusive. Use 1 to request every remaining height. Stop each source once its stage has completed.

~~~bash
set -euo pipefail
umask 077
mkdir -m 700 "$WORK"
args=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$WORK")
node column-intake.mjs header "${args[@]}" block 13 8101
node column-intake.mjs header "${args[@]}" block 1 8102
node column-intake.mjs receipts "${args[@]}" block 10 8103
node column-intake.mjs receipts "${args[@]}" single 1 8104
node column-intake.mjs proofs "${args[@]}" start 8105
~~~

* A stopped header or receipt source can be replaced by repeating its command with the next port. Already verified rows are reread from private files. Each column runs from high to low. The receipt phase starts only after the entire header chain joins the independently held origin.
* Use `block` if the archive supports receipt groups. In `single` mode the **receipt archive** supplies its own block, matched to the prior header before any individual lookup. The hash lists are hints. The complete receipt root is checked. A missing receipt cannot become an empty block.
* After an interrupted proof stage, keep its work directory. If it has a scope marker and no completed ordinary directory, run `node column-intake.mjs proofs "${args[@]}" resume 8106` with the available state service. If it completed before the interruption, verify it directly. A missing or corrupt retained row, incompatible reference or wrong chain is a failed attempt. Preserve it separately. Never edit the files to force agreement.
* All slots for the reconstructed accounts and posts are requested using the existing plan. The providers can see their queries, including the height and, for the state service, the relevant program and storage keys. This is not traffic anonymity. Do not paste the queries or a selector into an issue.

Before taking any source down for the witnessed outage, stop writing, then isolate the reader. Set SEAL to a new private file. Use separate media for the inputs, receipt and completed archive.

~~~bash
unshare -rn node column-intake.mjs verify "${args[@]}"
archive="$WORK/terminal/ordinary"
values=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF")
unshare -rn node range-reader.mjs seal "${values[@]}" "$archive" "$SEAL"
~~~

The final directory contains exactly five files. Keep the B-side copy independent of A. Retain failures and source observations privately. After cutoff use the isolated replacement reader with **only** those five files at COLD, the agreed values and the separately held seal. The staging directory, cache, ports and original builder are unnecessary. Use fresh private destinations. Supply the exact spelling by redirected private input only after the whole history passes.

~~~bash
unshare -rn node range-reader.mjs check "${values[@]}" "$COLD" "$SEAL"
unshare -rn node range-reader.mjs all   "${values[@]}" "$COLD" "$SEAL" "$BOOK"
unshare -rn node range-reader.mjs one   "${values[@]}" "$COLD" "$SEAL" "$ONE" < "$LOCAL_SELECTION"
~~~

Use [the private comparison procedure](range-pair.md#private-procedure-for-a-separate-source) for a witnessed exercise. Each holder finishes independently before exchange. Never share the name, selection, account row, receipt, private pin, or a guessable hash of the name. Report revision, roles, dependencies, request mode, times with uncertainty, counts, what was missing and the first disagreement. A stale or incomplete reference keeps the result incomplete.

## Reproduce the bounded check

~~~bash
unshare -rn sh -ec 'ip link set lo up
  exec node --test --test-concurrency=1 columns.test.mjs column-intake.test.mjs'
~~~

[Column checks](columns.test.mjs) · [Interrupted sources and fresh process](column-intake.test.mjs) · [Shared header and receipt checks](acquire.mjs)

On 26 December five groups ran using in-memory substitutes for local storage, process calls and loopback. The two 17-block exercises interrupted each of three roles, with a replacement after each interruption. They used 55 and 79 requests respectively. Both compared 24 receipts, 39 terminal slots, two funded transfers with all five components positive, two accounts and three posts. The mixed commands above also matched, with 66 requests and no additional requests during offline verification. A complete different branch failed the original reference. The recovery directory produced the same full book as the earlier [interval control](INTERVALS.md). The public example's book SHA-256 was `7194c712eb5b1d5b12d560ac79e1c710570e820dd45a64f4a2d9447da5242f69`.

In a separate fresh in-memory reader, omitting any of five ordinary files, four independent inputs or the seal stopped the local lookup before reading a name. No source was called there. The earlier [multi-interval tests](SOURCES.md) were repeated under the same adapters after extracting the common row checks, with 128 and 152 requests. Native listeners, actual process restarts on this revision, different operators, independent reference authentication, physical outage, transaction replay and public finality remain **NOT RUN**. Nothing in this check authorizes release.
