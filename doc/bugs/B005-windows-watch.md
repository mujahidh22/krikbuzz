# B005 · Windows development server restarts

During local testing with Node 26.15.1, the default watcher reported changes to `serve-static` and `iconv-lite` inside `node_modules`. Express restarted. Vite logged connection resets, logout returned 500 and the first 50-client test failed on a disconnect.

An attempt to scope the watcher to `src` and `db` still produced restart messages for the backend log and dependencies. The second load test disconnected. Removed the experimental command. The underlying file change notifications remain unexplained.

For a stable local run, use `npm run build` followed by `npm start` in the backend. This runs `dist/src/main.js` without watching. Rebuild and restart after editing the backend. Vite can keep running in development mode.

The compiled server passed the full benchmark through Vite. From the backend directory, set `$env:PORT="5173"` for the benchmark process and run `npm run test:live`. All 50 local clients received sequences 133–232 exactly once and in order. Across 5,000 receipts, median latency was 11 ms, p95 was 34 ms, p99 was 53 ms and the maximum was 76 ms. The longest gap between balls was 2,871 ms. This verifies the workaround. Native watcher restarts remain unresolved.
