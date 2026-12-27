# F012 · Offline scorecard

Baseline `223051a`. Install a versioned application shell and restore the last public match snapshot without caching credentials or private responses.

The production build generates two PNGs, the manifest and a content-versioned worker. IndexedDB holds the public card and cursor. Chrome reported no installability errors and Cache Storage contained six static files. An offline reload at 324 recovered through 329. A second reload at 336 retained the same score and disabled submissions. Reconnection reached 344 in game six and displayed the result from 339. Private headers, API reads, POST and cross-origin requests bypassed the worker in tests. Physical phone installation remains open.
