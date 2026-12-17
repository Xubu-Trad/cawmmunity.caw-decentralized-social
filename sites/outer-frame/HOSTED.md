# Reading 15 on the public domains

The [hosting record](evidence/release.json) identifies the two published revisions. The [browser report](evidence/https.json) records only public version identifiers, test conditions, dimensions, boolean results and aggregate observations of the public response. No account actions or public posts were made.

The measurements used fresh browser contexts on Windows at 1440 × 900, 390 × 844, 820 × 1180, 412 × 915, 1280 × 900 CSS pixels. The phone and tablet sizes are emulations. Each successful context verified the release stamp, number of preset choices, menu, one-click Hunter II, Old King, Ryoshi, Japanese selection, selected artwork, screen-edge geometry and seal placement. Each community context also checked the ordinary profile, Journal and Boards pages. It required the public guest response, no personal record, a sign-in action and no account controls. The fit before and after a scroll is recorded for each page.

For local review, install Playwright for Node and use installed Chrome and Edge. From this directory choose a new local folder and keep it private. This read-only check uses the real public domains. The script rejects writes, sign-in routes, different origins and a changed release string. It omits public post screenshots from the evidence. New publications require a new expected revision.

```sh
node public-read.mjs "$OUT" chrome iphoneSize ipadSize android msedge
```

The two labels ending in Size refer to viewport settings under Chrome. They do not launch Apple Safari. During the first Linux public run the desktop check passed, WebKit timed out and then Firefox could not launch. The following Windows runs are separate observations. Physical Safari, Android, native keyboards and two consenting hosted identities remain open.

## Copy and reload

The [earlier tab comparison](evidence/tabs.json) used a preview with the same sign-in policy as the release. An additional three-engine repeat timed out waiting for the local choice during a busy period, after [all 87 account scenarios](evidence/local.json) had passed. The [separate Chrome return test](evidence/fresh.json) checks the sealed release with a local provider fixture. It signs in a fictional reader, opens a child tab which retains an opener, opens a separate new tab, checks an independent phone-size context, reloads the original tab and repeats a deliberate sign-in and sign-out. All new views must show the guest controls.

```sh
node fresh.mjs "$NEW_PAIR" "$OUT"
```

The login tests are strictly loopback only. An active account on one device and visits from another physical device require a separate verification with consent. These reports do not assert that the authentication provider revoked any personal session.
