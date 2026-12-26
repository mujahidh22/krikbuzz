# B002 · Game rollover hides the winning delivery

**Found during F003 review** — The UI immediately switches to the next cycle but the closing ball belongs to the previous game. Filtering the feed by the active cycle alone hid that delivery before a fan could see it.

**Fix** — Preserve the closing delivery alongside the previous result and make its score distinct from the new game's opening score. Check a chase ending on a wide.

**Regression** — `frontend/tests/recovery.test.ts` replays a winning wide twice. The new game has zero runs, the previous finish shows one run and the duplicate is ignored. The test passed.

**Closed** — The previous-game result now includes the last ball and its original score when that game is in the recent feed window.
