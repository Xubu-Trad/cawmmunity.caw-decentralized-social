# International access review · 14 December 2026

**Source baseline** [03a9e065](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/03a9e06546033454094a07ac1e69a18a2005aa94) and the public pages at [cawmmunity.tech](https://cawmmunity.tech/) and [cawmmunity.codes](https://cawmmunity.codes/). Both apex pages returned HTTPS 200 during the check. The user-facing site and guide are separate projects. The live host adds its own scripts. This change builds into a new directory, with no publish step or infrastructure change.

## Where people get stuck

[ahdmesh's signed-out Safari report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/72#issuecomment-7702876523) identifies a loss of meaning, not a particular network failure. We checked the public HTML, the website source, the Journal worker, both generated projects and the separate Sepolia adapter. Browser translation of the English UI was the reader's workaround. Neither the source nor the report establishes which translation model, sentence or browser behavior caused the loss. **Safari reproduction and fluent evaluation remain INCOMPLETE.**

| Order | What the audit found | Change and way to check | Still open |
| --- | --- | --- | --- |
| 1 · Entry | English headings and long technical explanations came before the first question. No native Japanese switch. | Header switch before sign-in, a short illustrated welcome, read and ask links, guest status, guide on demand. Choose 日本語 and follow both paths. | Signed-out Safari reading by a fluent visitor. |
| 2 · Orientation | The Journal, trial receipts and topic pages share the same visual vocabulary. The messages board could sound private. | A dedicated General discussion link. Search matches codes and both names. UI labels separate samples and the hosted Journal. All 29 topic links open real pages. Check the public warning before entering text. | Observe someone finding their first conversation without help. |
| 3 · Leaving | A provider login can be confused with a wallet. A handle can be mistaken for anonymity, or deletion for erasing a chain. | Visible pre-login disclosure, signed-in export and deletion, separate sign-out and provider information. Verify the copy against [the Journal API](../flock-api.mjs). | Real provider screens, backups, retention and a migration to another identity service are outside this fixture. |
| 4 · Words | Fixed English status text in controls, error handling, captions, board links and custom themes. Fixed date formatting. | Named local catalog entries, exact error mapping, Japanese document language, localized dates, plain modes, wrapping checks and a [26-term glossary](./messages/ja.json). | Human terminology and register review, assistive technology and IME testing on Apple devices. |
| 5 · Evidence | Exact receipts, fee examples and transfer risks could be changed by translating a whole document. | Translation applies to interface leaves. Signed text, tags, amounts, hashes and raw review lines have their own display paths. Test a stale transfer before and after signing. | A contract-level amount guarantee would require a separate rule decision. |
| 6 · Guide | Long commands and research were the only route into some questions. | A bilingual overview, all 14 decisions with question, trial and prompt, and four working examples. Raw excerpts, the underlying register, commands, classic pages and linked reference material remain in English. | Full technical translation and second review of financial text. |
| 7 · Motion | A skipped animation stage on a slow compositor and a potential collision between long labels and artwork. | Keep the art intact. Bound redraws, adapt the temporary layer, separate compact text and image, preserve reduced motion and user controls. | Actual Safari rendering, low-end battery use and VoiceOver. |
| 8 · After this preview | No Japanese catalog can make the current provider replaceable. | Keep the preference local and the review host disposable. No locale cookies, account read, network query or wallet prompt to choose a language. | Independent operation and portable authentication require their own tests. |

## Comparison with GilgameshCaw

Checked the following files at [97cd13f](https://github.com/GilgameshCaw/Caw/tree/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59) and their path histories. Changes below are observations of that revision. They do not establish which options a live operator has enabled.

| Source | Last path change inspected | Lesson |
| --- | --- | --- |
| [Locale registration](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/i18n/index.ts) · [provider](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/i18n/I18nProvider.tsx) | `2ea64abca9` · `cf15248fab` | Centralize language state. Treat an English fallback as an uncovered key in review. |
| [English](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/i18n/locales/en.json) · [Japanese](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/i18n/locales/ja.json) | `b912449507` · `1e430063f9` | Count shared keys, extras and omissions independently. Matching totals would not prove parity. |
| [Switcher](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/components/LanguageSwitcher.tsx) · [settings](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/pages/LanguageSettings.tsx#L215-L220) | `c24fe2dcd4` · `b912449507` | Give a reader direct control. Keep interface language separate from permission to transmit a post. |
| [Catalog fill](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/scripts/i18n-fill.mjs) | `c7c3fd0c96` | A machine-filled file still needs review for terminology, tone, omissions and inverted warnings. |
| [Client route](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/utils/translate.ts) · [node route](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/api/routes/translate.ts) | `b912449507` · `4f0b4f1ed1` | Distinguish browser-to-provider calls from node-mediated calls. Both can disclose the source sentence. |

English had 2,016 nonmetadata entries. Japanese had 2,006, of which 2,002 matched English keys and four were extra. 
### Fourteen missing keys

~~~text
language_settings.dm_route.browser.description
language_settings.dm_route.browser.title
language_settings.dm_route.description
language_settings.dm_route.node.description
language_settings.dm_route.node.title
language_settings.dm_route.title
main_layout.close_menu
main_layout.open_menu
messages.back
messages.new_message
messages.options
messages.settings
notifications.dismiss
profile.more_options
~~~

The settings page actually renders `language_settings.privacy_notice`. Both catalogs describe Google and no retained copy. That description alone cannot explain the available node route with its multiple providers and public-text cache. This is a risk of relying on translated notices after behavior changes. It is not evidence of any particular private message being sent or retained.

[PR 114](https://github.com/GilgameshCaw/Caw/pull/114) records throttling, privacy relay issues, repeated requests and poor failure feedback. The landed work includes provider fallback and a bounded public cache. The discussion records stricter source/target validation at `053fc01` and a cherry-pick into master. [The later instruction change](https://github.com/GilgameshCaw/Caw/commit/06e6ba788) favors faithful language. Useful lessons are to bound input, validate the locale before using it, separate errors from content and give the reader a recovery path. Server fallback can expose text to additional organizations. Skipping a cache does not prevent disclosure in transit. We adopted no upstream service, dependencies or DM route. There is no evidence of a common cause with the Safari report.

## Translating content is a different decision

[Seven bundled examples](samples.mjs) have optional Japanese readings. The parent text remains visible when the disclosure opens and the second text is labeled as a draft. Match the author, exact original and example ID. If any differ, show only the original. This control is confined to fixed fixtures. Authenticated receipt examples and live posts are outside it.

Live translation stays off. A future optional path should:

1. Work without translation. Start only from an explicit request on a public post. Avoid background disclosure or an automatic server fallback.
2. Prefer a reviewed on-device engine. [Browser-local translation](https://developer.chrome.com/docs/ai/translator-api) may require a model download and has uneven support. No local model was installed or certified here.
3. Keep the source visible. Bind the reading to the original bytes. Preserve names, hashtags, links, quoted text, quantities, identifiers and negation. Reject a partial or altered result. Use the original for export, quoting, signature checks and evidence.
4. Disclose destination, plaintext fields, retention, costs and availability before any external request. Support turning it off. Keep DM decryption and recovery outside this feature. No external DM translation or silent relay.
5. Test offline operation and provider failure with real readers before enabling it. The deployed Journal remains public, including the page named Whispers.

The language and reflow checks use [W3C language guidance](https://www.w3.org/International/questions/qa-html-language-declarations) and [WCAG reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) as references. This is not a certification. The [WebKit engine in Playwright](https://playwright.dev/docs/browsers#webkit) is a separate check from Safari on Apple hardware.
