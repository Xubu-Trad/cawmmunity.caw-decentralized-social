# Who earns a like? · 「いいね」の報酬は誰に？

**Optional offline draft, 31 December 2026 UTC.** [WD-27 suggested](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8252139300) starting with one question, showing its sources and making room for other readings. This separate implementation lets you do that without joining the Journal. It changes neither public website nor the queued Reading 17.4.18 release.

**日本語は下訳です。** [questions.html](questions.html) をダウンロードし、ブラウザーで開いて「日本語」を選んでください。最初は問い05です。「全14問を見る」からほかの問いにも移れます。原文を読んで、選択肢にない意見や疑問も書けます。投票・集計・投稿・自動保存はありません。ページを離れる前に、残したい文章をコピーしてください。原文リンクを開くとGitHubに移動します。ゲームへのリンクはありません。[問い05を文章で読む](../ja.md)。

1. Download [questions.html](questions.html) with GitHub's **Download raw file** control. Open the saved file in your browser, including offline. You can also [read just the example](../en.md), or use the [read-only file for 29 languages](../README.md).
2. A like in the hosted Journal is free. In this proposed trial, imagine the writer still owns the name and there are other eligible stakers. Should the name get all 2,000 test units or should it get 1,600 with 400 going to stakers? Open the original lines. Either reading, another idea, a reason alone or skipping the question is possible.
3. Check your draft. Choose **Select text** and copy it yourself if you want to keep it. Changing languages or moving between questions keeps drafts on the open page. Reloading or leaving clears them. You never need to post or return anything.

The 14 short examples highlight one aspect of each [open decision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/6cd8a7959b380c0a61f3aa3a4475960eef8b09f7/docs/community-review/README.md#living-decision-map). The [exact trial proposal](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/6cd8a7959b380c0a61f3aa3a4475960eef8b09f7/docs/community-review/round.json), conflicts and dissent remain authoritative for review. None has been adopted. Question 05 leaves post-transfer recipients open. Quoted lines stay in the original English. Japanese explanations are preliminary.

## Privacy and scope

The page keeps text in memory. It has no submission, tally, wallet, game link, analytics, browser identifier, storage or clipboard permission. Source links open GitHub only on request and omit the referring page. Downloading this file or opening a link still contacts GitHub. Extensions, input tools, shared devices or copying text can expose a draft. Omit personal, confidential or recovery information.

A browser can be reset or shared. Counting browsers would misrepresent people. Showing sample numbers as results would also influence readers. A future discussion summary would need consent for the exact text and attribution, a correction path and room for dissent. Counting responses cannot authorize a release. The [recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged.

## Reproduce the checks

With Node 24 from this directory, point `CAW_PRIMARY` at the [pinned directory](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/6cd8a7959b380c0a61f3aa3a4475960eef8b09f7/sources/primary). The two source files are checked against their expected SHA-256 digests after normalizing CRLF. The checked-in file uses LF, is 32,622 bytes and has SHA-256 `dbe3a4add90895c38ccd47cefd12b5e0c52d7d0e2b66402478300b2978afe3e2`.

~~~sh
CAW_PRIMARY=/path/to/pinned/sources/primary node --test check.test.mjs
node render.mjs my-new-copy.html
~~~

The four local checks compare the generated file, content policy, both question sets and all 49 quoted lines. No network, credential, login or records are required.

With Playwright and a supported browser already installed, run the following checks with new output directories. `CAW_PLAYWRIGHT` may specify a local Playwright module and `CAW_BROWSER` the matching executable. Repeat using firefox and webkit as the last arguments and different output folders.

~~~sh
node browser.mjs questions.html check-standalone chromium
node journal.test-client.mjs /path/to/reading-17-4-18-pair check-invite chromium
~~~

Only the second command needs the [exact 17.4.18 pair](../../../READING-17418-CANDIDATE.md). It applies [a dismissible invitation](journal-card.mjs) in memory to the pinned Journal client. The card appears only on the English or Japanese Journal home. It opens an isolated tab and dismissal returns focus to Refresh. A fictional guest response supplies an empty feed. All routes are intercepted locally. The original files, API, member flows and game remain untouched. No public link to this prototype is installed.

| Check | Windows Edge 159 | Linux Firefox 146 | Linux WebKit 26 |
| --- | --- | --- | --- |
| Offline handout, all 14 prompts per visit | 6 passed | 6 passed | 6 passed |
| Guest Journal invitation, including Spanish unchanged | 6 passed | 6 passed | 6 passed |

The handout checked 320, 375, 390, 820, 844 and 1366 pixel widths with keyboard selection, sources, language switching, inert markup, draft review, clearing and reload. Zero outside requests. The separate invitation checks used the same widths with zero writes or outside requests. WebKit did not navigate to a local file in this environment, so it received the same bytes through intercepted loopback in an isolated network. The WebKit screen capture hook attempted to inject a style forbidden by the policy. Capture was disabled there while retaining the checks and policy. These are browser simulations. Physical devices, native translation review and hosted integration remain unverified.
