# Reading 16.1 · In Clear Light

The [guide](https://cawmmunity.codes/) went first on 18 December at 14:45 UTC, then the [Journal](https://cawmmunity.tech/#journal) at 14:47 UTC. Guide version **36** and Journal version **33** use [source 49e7332144](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/49e7332144fea980f93c2a1ed4c06ce95894c1fc/sites/clear-light). Both kept public access. Their previous versions were 35 and 32. The [release record](evidence/arrival.json) contains timestamps, checksums, HTTPS redirects and deployment results.

## What changed for readers

Opening the Journal from the guide keeps the title and first controls visible while posts arrive. Previously the scroll position could move as the browser filled the feed. [Reproduce the earlier problem and the fix](ARRIVAL.md). Only two layout rules and the version labels changed. The ornament surrounds the visible screen as the page scrolls. Explore moves with the picture.

On 20 December, fresh browser runs reached the real websites over HTTPS. All 33 guest reads stayed public. Across 18 page visits we measured the frame 128 times. Twelve journeys followed illustrated links and used Back, including a Japanese phone layout and a Persian desktop layout. Both www addresses returned 308 redirects to their respective homepages. The script and stylesheet matched the release byte for byte. The hosting layer inserted its challenge script into the homepages. The verifier compared the complete surrounding HTML.

[Delayed responses](arrival.py) with invented posts passed in 36 local cases across twelve themes and three engines. The hosted tests read public information only. We did not access real accounts or confirm physical Safari behavior. These results cannot settle a report of unexpected account controls on a second device. If you see an unfamiliar account, close the page without editing it and report only the visible controls.

## Separate issue during local sign-in

An occasional Firefox test stayed in guest mode after a local sign-in. The wall clock had stepped back after a valid prompt appeared. The trusted click was refused before the browser requested the fictional profile. No other profile came into view. A separate [timing test](TIMING.md) covers this case. No test here demonstrates an unexpected login on another device.
