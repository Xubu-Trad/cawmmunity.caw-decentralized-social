# When a page is interrupted

Reading 16.3 is a candidate for the Journal and developer guide. Start with the exact released Reading 16.1 pair and keep the [tab confirmation deadline and optional restart](TIMING.md). A saved draft, local trial or Git commit does not change what the public sees.

## What happened

On an ordinary local Firefox return we opened a page, used Back, moved forward and immediately pressed Back as the next page began loading. Firefox canceled `i18n.js` with `NS_BINDING_ABORTED`. Some smaller, deferred scripts had already arrived. They tried to initialize an editor, artwork and controls on the outgoing page without the language functions. Six exceptions followed. Both destination views stayed public. This is separate from the report about an iPhone and another device. We have no reproduction of one person entering someone else’s live account.

## What changed

[Startup checks](start.mjs) keep those initializers from running when the language file is absent. A failed sign-in return drops its pending marker and removes the return parameter. The surviving reader displays a local scene with a manual Refresh button. There is no automatic reload, renewed invitation, profile lookup, form, tracking pixel or remote font. Refresh makes a clean visit. A person who wants to sign in still needs the full provider trip and a separate confirmation.

The recovery screen uses the existing Vale images. It honors a supported carried language or saved language without guessing from device settings. The built-in recovery line, Draft and Refresh labels work even when the catalog has not loaded. Every translation remains preliminary. The regular release keeps all twelve presets, the full-display frame and both Plain modes. Recovery depends on the remaining page assets. A complete network outage may prevent even the static page from loading.

[Normal navigation](history.mjs) has no request routing. Playwright [disables HTTP caching when routing](https://playwright.dev/docs/api/class-browsercontext#browser-context-route). The [three-engine check](history.py) records the [pageshow event](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event) at each actual Back navigation. A reload and a restoration from memory are different outcomes. Neither a synthetic event nor a headless browser with phone dimensions proves a physical Safari restoration.

The [interruption test](start.py) uses routing deliberately to skip exactly one local catalog request. It checks the focus target, keyboard activation, 44-pixel touch targets, visible text, draft marker, text direction and lack of personal requests. On the Journal, it also returns from the fictional host with a valid local provider session, loses the catalog, confirms there is no editor and refreshes into a public view. The guide uses a static worker with no personal data.

## Reproduce

Use Node 24, Python 3, Playwright with Chromium, Firefox and WebKit, and fresh private output directories. The desktop checks also need Chrome and Edge. Start from a local Reading 16.1 directory named `arrival` built with the [previous instructions](TIMING.md). Never pass a real browsing profile or database. The default account test stops on the first refused invitation. `CAW_CONFIRM_RESTART=1` allows one visible manual restart per login. It records every refusal and verifies zero entry requests before the restart. Both modes require one successful, explicit confirmation and 34 checks per engine.

~~~sh
set -eu
s=sites/clear-light
node "$s/build.mjs" arrival candidate preview --start
PAIR=candidate node --test "$s/isolation.test.mjs" "$s/time.test.mjs"
python3 "$s/history.py" candidate navigation
node "$s/history.mjs" candidate desktop-navigation
python3 "$s/start.py" candidate interrupted
python3 "$s/accounts.py" candidate first-attempt
python3 "$s/other-browser.py" candidate phone-first
python3 "$s/timing.py" candidate clocks
python3 "$s/retry.py" candidate retry.json
python3 "$s/arrival.py" candidate landing.json
node "$s/separate.mjs" candidate regular
node "$s/fresh.mjs" candidate fresh
node "$s/switch.mjs" candidate 16
~~~

For a separate retry trial use `CAW_CONFIRM_RESTART=1 python3 "$s/accounts.py" candidate manual`. Preserve the first result. The ordinary browser checks do not adjust clocks. The dedicated deadline tests use disposable pages with controlled clocks. Sample media checks require the [local fixtures](README.md#local-reproduction).

Use the full Git source revision in `SOURCE` for a stamped build and compare every byte before staging. Keep hosting credentials, checkout paths and account traces private.

~~~sh
node "$s/build.mjs" arrival pinned "$SOURCE" --start
python3 "$s/verify-pair.py" arrival candidate pinned reviewed.json
~~~

The two HTML stamps are the only expected differences between preview and pinned per site. Compared with Reading 16.1, each site changes two pages, the final stylesheet and nine scripts. The serving code, database binding, two migrations, Journal API and all illustration bytes stay unchanged. A compatible release starts with the guide and verifies it before updating the Journal. For a rollback to Reading 16.1 retain the current data and bindings. Follow the [signed-out checks](TIMING.md) only on actually published versions.
