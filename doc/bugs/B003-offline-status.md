# B003 · Offline browser still showed Live

In Chrome network emulation, the existing socket could stay open when the browser went offline. The UI waited for the watchdog, leaving the Live badge and submit controls available. Reproduce by enabling offline mode on an active match.

`useMatch.ts` now handles offline and online events, invalidates in-flight recovery attempts, closes the stale socket and resumes from the retained sequence. The scoreboard remains visible with a timestamp. On the rebuilt bundle Chrome reported Offline immediately and returned to Live after reconnection. A separate ten-client probe checked every missing sequence. A cold offline reload still requires the later PWA milestone.
