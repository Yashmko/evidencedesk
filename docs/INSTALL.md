# Install and operate

Use Node 24.12 or later in the 24 series, npm and a current browser. This project uses native Node TypeScript stripping and node:sqlite. Tested on Linux with Node 24.22.3 and npm 11.19.1. Allow about 600 MB for the checkout and installed dependencies plus space for the npm cache, local documents and optional browser tools.

1. With authorized access, run `git clone https://github.com/Yashmko/evidencedesk.git`. Alternatively unzip the source archive or use `git clone evidencedesk.bundle evidencedesk` for offline history.
2. In the directory containing package.json run `npm ci` and `npm run build`.
3. Run `npm start`, then visit http://127.0.0.1:3000. Keep the terminal running for background work. Stop with Ctrl+C. Starting again reopens the same local store.
4. Choose a sample or attach files. On small screens select a highlight to switch panes. History opens prior audits, including incomplete ones. Delete removes the audit and its dependent rows.

`npm run dev` builds once and starts both processes. Repeat after changes. TypeScript runs directly on the server. Build errors on older Node versions require a runtime upgrade. If the worker is stopped while the server stays open, run `npm run worker` in a new terminal. Only one active worker per store is supported. Use the same working directory for both.

## Optional features

Export settings in your shell. The example environment file documents names and is not loaded automatically. For PowerShell use `$env:DESK_PACE = "400"` and the equivalent for other settings.

* PORT changes the HTTP port. DESK_DIR selects a private storage folder, default .data. Back up this entire directory with both processes stopped.
* DESK_PACE adds up to 2 seconds between claim slots for manual demonstrations. DESK_STEP_PAUSE is a test observation window at intermediate checkpoints. Neither is needed in normal operation.
* Set DESK_ONLINE=1 before startup for **Add public link**. Enter one direct HTTPS PDF, TXT, MD or CSV URL from a listed government host, no query, credentials, fragment or redirect. Only the requested publication is fetched. The report and attachments are never sent. Test with `node scripts/public.ts` to fetch a Census publication. On networks requiring a system proxy, Node supports NODE_USE_ENV_PROXY=1. Ensure NO_PROXY covers loopback when using the local ranker.
* For optional local model ranking, run a trusted [llama.cpp](https://github.com/ggml-org/llama.cpp) server on loopback with a model already on your computer. For example `llama-server --host 127.0.0.1 --port 11435 -m /path/to/model.gguf -c 2048 -t 2 --alias smollm2 --no-ui`. Export DESK_MODEL=smollm2, run `npm run test:model` and start EvidenceDesk with that setting. Enable local ranking in Settings for your uploads. The server must support structured output at /v1/chat/completions. A timeout, oversized context or invalid choice falls back to lexical order. The UI and timeline distinguish request, use and failure. No remote provider or key is needed.
* The live smoke check used llama.cpp b13805 on CPU with the [SmolLM2 135M](https://ollama.com/library/smollm2:135m) model layer (SHA-256 f535f83ec568d040f88ddc04a199fa6da90923bbb41d4dcaed02caa924d6ef57). No weights or model runner are bundled. On a 2 GB machine use the default mode, small files, a single tab and no parallel test processes. The full browser and video tooling belongs on a larger machine.
* Chromium automation uses CHROME_PATH, /usr/bin/chromium or Playwright's installed Chromium. Run `npx playwright install chromium` where needed. The browser suite uses port 3145, model smoke test 3148, recording 3150. Each uses a new temporary database. The CI file is manual and self-hosted only. No hosted runner is scheduled.

The locked OpenTelemetry core override resolves advisories in the transitive trace stack. npm may warn about deprecated trace-base, protobufjs lifecycle scripts or Vite ignoring client directives in Lucide. The production build and checks completed with those warnings.
