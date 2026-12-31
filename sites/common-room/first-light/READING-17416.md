# Reading 17.4.16 · Readable amounts on small screens

31 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/d70894123dd02fa9b801de7fc5afa4d2d24cc7dd/sites/common-room/first-light/question) · [Public version and test results](question/reading-17416.json)

On a narrow phone, a Spanish heading split inside a word even though the table fitted the screen. The first checks measured the edges of the table. They missed the break inside it. Both [the Journal homepage](https://cawmmunity.tech/#question-05) and [the guide](https://cawmmunity.codes/#question-05) now give headings room according to word length. Amounts stay on one line. The Bengali column uses the same words for people who stake as the question above it.

The [two readings](READING-17415.md) remain open. A reader can draft text without an account. Copy the draft before leaving. The draft field does not post anything. A [follow-up in the discussion](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104#issuecomment-8244383386) favors a written summary after a quiet week and explicit agreement for trial use. No community vote or trial clock has begun.

## Both public domains

| Site | Version | Hosting source | UTC | Worker bytes | Prior version |
| --- | ---: | --- | --- | ---: | ---: |
| cawmmunity.codes | 60 | `e120f90ac7da924a0a769d5eac9217e74e17fdca` | 05:00:18 | 33267877 | 59 |
| cawmmunity.tech | 56 | `6dcf072026e4ba71bd72705bd28bd64fa26cee37` | 05:00:42 | 33402349 | 55 |

Both remain public. The guide went first. Each site changed two versioned HTML files, the style sheet and one Bengali label in the packaged script. The worker was rebuilt. The rest of that script, all 837 WebP files on each site, sign-in logic, game code, migrations and Journal data binding stayed unchanged. To undo this update restore the two prior website versions only. Keep user data and access settings.

## Reproduce the checks

* Follow the [browser and layout instructions](question/README.md#keep-names-and-amounts-readable-at-phone-width). Edge, Firefox and Linux WebKit each checked 29 languages at ten widths in two reading modes. That gives 1,740 renderings of the paired markup. The tests check bounds, unbroken amounts and line numbers, plus mid-word breaks for Latin, Greek, Hebrew and Cyrillic. They do not settle language quality. Non-English labels remain preliminary.
* The stamped build passed 129 automated checks. Two fictional local members in Edge exchanged chat, reached showdown, left and joined another table without sharing chat between matches. The [previous paired tests](READING-17415.md) covered all three engines.
* For the published release, three browsers each made eight signed-out visits to the question and eight to the game, launcher or guide. All 48 found the expected release. The question heading was visible on arrival in 24 of 24 cases. The public checks made no sign-ins, posts or game writes. Screen sizes are emulated. The checks do not cover physical devices, real member pairing or messaging between live accounts.

Open **♠ Hold’em** in [Journal](https://cawmmunity.tech/#journal) or Explore. Select **Table chat** on phones. The [hosted game](table/README.md) is for play chips. The host can see cards and chat. Never use it to exchange recovery information. [Independent recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is still on hold. No public protocol activation, real-fund use or independently trusted checkpoint is claimed.
