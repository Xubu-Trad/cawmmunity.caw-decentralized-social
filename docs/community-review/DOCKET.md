# What was said about each rule?

**Every question remains open.** [Read the proposal and alternatives](README.md) or run the offline reader. Someone can support a trial, oppose a permanent rule and object to the choice of decision procedure. Keep those positions separate. A reply does not settle an objection. Someone reproducing a failure or a success has made an observation. Only an explicit new statement about this round belongs in its decision record.

### Read the open questions

Use Node 24 in this directory. No network, sign-in, key, installation or wallet is required.

~~~sh
node --test review.test.mjs readings.test.mjs docket.test.mjs
node docket.mjs
~~~

Check the [pinned text and research draft](README.md#try-two-different-readings) separately. The reader lists each choice and its competing reading, the corresponding context identifiers in [the public discussion](READINGS.md), and three open entries for the process, trial and permanent use. Its default transcript contains zero formal entries. Existing questions and objections are recorded in the context. Nobody has been counted as agreeing by omission. The initial count and head for formal entries are

~~~
0 691fe76610e7fe8f8b2f4f4ac9c8c9435881b97d648ea2f07f03d5c4cb361dd3
~~~

### Check a later record offline

1. Keep the exact proposal, working draft and sources independently. Compare the earlier [discussion export](READINGS.md#verify-the-public-record). Public observations already attached to a review cannot be recycled into an endorsement through another path to the same comment.
2. Collect only new, explicit, public positions on a named row and scope. Check each link, author and full text against more than the submitter's copy. Save the [event array](README.md) in time order. Its internal prior field always refers to the event audit head, starting at the round digest. Preserve the original order for events with the same time.
3. Save a separate JSON array with one object per event in exactly that order. Each object has only `html_url`, `login`, `created_at` (UTC seconds ending in Z), and `body`. Use the full GitHub comment text, with no trimming. Never include private material or credentials. Only line endings are normalized to LF.
4. Supply both whole arrays and the independently saved **transcript** count and head. This second digest includes text and time. It differs from the event audit head. Inputs are bounded to 1 MiB each and 1,000 events. If exceeded, keep the original record intact for review.

~~~sh
node docket.mjs "$EVENTS" "$BODIES" "$SAVED_COUNT" "$SAVED_TRANSCRIPT_HEAD"
~~~

Keep the returned transcript count and head in another place before the next review. A failed comparison means preserve both copies and report the difference. Do not reset to zero. Matching records cannot show an omitted position, prove identity or establish that the editor classified a comment correctly. Check the public text and record contrary interpretations and off-platform objections as well.

For each scope, event numbers point into the history. A withdrawal must refer to an open objection by the same handle in that same scope. It cannot erase history or withdraw a failure. The program has no way to certify an operator, override dissent, decide a threshold or authorize release. The [decision procedure](README.md#a-proposed-public-decision-procedure) itself needs agreement.

### Result on 26 December 2026

Fifteen checks in the three files above passed using an in-memory JavaScript runner with file and Node interfaces supplied by the runner. Rechecked 33 public source objects against their saved digests, including the earlier 24. Four new checks cover every open scope, aliases for the same observation, an objection and failure that persist across replies, and changes to an earlier export. Synthetic events exist only in tests. This result excludes a native command-line rerun, live custody, a vote and release approval.

[WD-27 independently ran all 45 Node checks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/101#issuecomment-8093305773) at `5a5af2d4` from a clean archive on Node 24.20.0. This included the docket. No ruling was made on the procedure or on any of the questions.

**26 December update.** [WD-27 ran 45 checks on fe1494b6](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/101#issuecomment-8096201690). The later local run checked 43 public objects against the original text while retaining the earlier 33-entry commitment. All 46 local tests passed, including a new check that an offer to help and a partial reproduction remain context. The public discussion grew. The formal transcript remains empty and the [decision map](README.md#living-decision-map) remains open.
