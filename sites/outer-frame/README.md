# Reading 15 · The Outer Frame

## What a visitor sees

Open [the Journal](https://cawmmunity.tech/#journal/profile) in a new tab. The first view should offer sign-in. A public name, picture or post is available to other readers. **Edit profile**, **Export**, **Delete**, **Sign out** and signed-in posting belong only to the person who opens their own account view. A guest can still draft a post on the page without publishing it.

To use your account, choose **Sign in with ChatGPT**, complete the provider step, then choose **Continue in this tab**. **Read as a guest** is focused first. The prompt times out after five minutes. Changing Journal sections within the same page keeps the active view. Reloading, opening a link in another tab or leaving and coming back starts with a guest view. Save anything you want to keep before leaving the page. **Sign out** ends the local view and directs the browser to the hosted sign-out page. Reloading alone leaves the provider's session under its own controls.

Both homepages and their reading views use one non-interactive frame fixed to the visible screen. The frame follows the viewport through scrolling, rotation and resizing. The four corner engravings are separate from the artwork, and the Explore seal still defaults to the lower right of the picture. Plain mode, frame off, forced colors and print intentionally hide the decoration.

## What changed

A same-browser child tab with an opener could inherit the older Journal preference. A reload could keep it too. This happened in all three local rendering engines. A separate unsynced profile stayed a guest. Those observations do not establish why another device appeared signed in. [Browser documentation on tab storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage) explains the copying and lifetime.

* The new Journal keeps the active account choice in page memory. The temporary return marker contains no identity, never grants access and is removed before the choice. No name, account number, token or draft is attached to the sign-in return URL.
* Public reads omit browser credentials. The Journal ignores hosted identity on the public path. Account operations require current provider identity and the existing per-request checks. The new page header is a compatibility check for retiring earlier clients. It has no authentication authority. Public readers never receive a personal editor from a stale account response.
* A hidden document masks a personal view. When foregrounded, it must check the current identity. Sign-out removes editors, cancels pending requests and tells sibling tabs to forget their active views. A change of identity clears old drafts. The public and personal feed responses remain private and non-cacheable.
* No production data copy, migration, access policy change, alternate authentication service, wallet, signature, contract or payment. Whispers is public. Private messages remain an unsent preview. Translation review is open.

## Evidence

The [release record](evidence/release.json) identifies the two existing public projects by URL and the actual saved versions, source revisions and worker hashes. Both hosts returned the release marker over HTTPS. Each www host redirected once and retained the theme. Reload tabs left open across the update.

The [local tests](evidence/local.json) covered 29 cases in each of Chromium, WebKit and Firefox, 11 independent Chrome and Edge profile checks and 19 social and media checks in each installed browser. Eight additional server tests passed. The dropped connection in the account test is deliberate. The [display check](evidence/display.json) recorded 96 cases with the home, Journal and Boards views, including the actual scroll position on each page. Each check used the sealed release.

## Local reproduction

Use the exact [Reading 14](../night-watch/) package including its two compiled sites, paired inventory and release manifest. The offline builder checks their digests. Use Node 24 and Python with Playwright and local Chromium, Firefox and WebKit binaries. Set `CAW_WEBKIT_BIN` and `CAW_FIREFOX_BIN` only if using custom binaries.

```sh
cd sites/outer-frame
node build.mjs "$READING14" "$NEW_PAIR" dca612b60d669a2df8c2e0dcef2e405f3eacc25d
PAIR="$NEW_PAIR" node --test isolation.test.mjs
node preview.mjs "$NEW_PAIR" 0 tech
```

In another terminal, set `TEST_URL` to the printed loopback URL. Use an empty output directory. The fictional provider is only in the local test server. The deployment contains none of its test identities or routes.

```sh
export TEST_URL
python3 return-views.py "$OUT/tabs.json" --guest
python3 isolation.py "$OUT/accounts"
python3 bounds.py "$OUT/display"
python3 matrix.py "$OUT/tech"
```

Restart the fixture for `codes` and point `TEST_URL` to that listener for the other homepage matrix. Separate installations of Chrome and Edge with Playwright for Node can also run `node separate.mjs "$NEW_PAIR" "$OUT/windows"`. This creates two disposable regular browser profiles and a fresh private context. It never attaches to a person's browser. Use the previous preview server and omit `--guest` for the historical baseline.

## Physical verification still needed

Two consenting people should use different, unsynced browsers on separate devices. Do not send identities, cookies, account exports or screenshots of personal data. Start with one iPhone signed in deliberately and check the other device without signing in. Then use an unrelated consenting account there. Check both tabs independently, sign out on just one device and return using Back. Verify that a newly opened tab cannot reopen either account. Scroll from the header into a thread, rotate and check all four corners with browser controls expanded and collapsed. Report only control names, screen class and pass or fail.

If another person's controls appear unexpectedly, stop without using them. Record only the website version, time and control names and [contact hosting support](https://help.openai.com/en/articles/6614161-how-can-i-contact-support). The site cannot inspect other devices or revoke the provider's sessions globally. Do not treat a local test pass as proof about those sessions.
