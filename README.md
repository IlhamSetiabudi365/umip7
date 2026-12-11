# UMIP7

A local browser companion: give it a task, review its plan, and let it search Google using a visible agent cursor. It returns a short findings report with links, based on visible search results. The agent runs in WSL; a dedicated Windows Chrome profile keeps browser input separate from your real cursor.

## Run

Requires Node.js 22.9+ and Windows Chrome (Edge is a fallback). No npm packages need installing.

From a normal WSL terminal:

```bash
cd /home/ilham365/projects/umip7
cp .env.example .env
```

OpenRouter is the default provider. No OpenAI API key or OpenJev installation is needed. Create an [OpenRouter API key](https://openrouter.ai/settings/keys) then edit `.env`:

```env
LLM_PROVIDER=openrouter
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_MODEL=openrouter/free
LLM_API_KEY=your-openrouter-key
```

OpenRouter requests are locked to `openrouter/free`, including when an old model setting remains in the environment. No paid model fallback list is sent. Provider maximum prices for prompt, completion, request and image are set to zero. Keep existing `.env` settings when upgrading; do not copy the example over a populated configuration.

The model must accept images and produce the action JSON and a short report. `LLM_JSON_MODE=false` omits the response-format parameter for local servers without that feature; OpenRouter always requests JSON mode and requires compatible providers; JSON output is still required. `LLM_TIMEOUT_MS` defaults to 120000; increase `TASK_TIMEOUT_MS` if necessary. Existing `OPENAI_MODEL`, `OPENAI_BASE_URL` and `OPENAI_API_KEY` settings remain supported as legacy aliases, but use the neutral `LLM_*` settings for new configurations. A legacy base URL explicitly overrides the provider default, so remove it when switching providers.

The free router filters for the capabilities present in each request: screenshots require vision, and the JSON response format requires formatting support. It randomly selects among compatible free models; it is not a quality ranking. Provider fallback is enabled. Busy/temporary failures (408, 429, 500, 502, 503, 504) and network failures get at most two additional attempts, with interruptible backoff and a shared request deadline. Retry-After is honored; waits longer than 30 seconds end with a retry-later message rather than retrying too early. Authentication, policy and credit errors are not retried. If compatible free capacity or account quota is exhausted, the task reports an error without switching to a paid model. Failed attempts can count against free quotas.

The activity log records retries and the model ID reported by OpenRouter. The specific model may change between decisions. Our browser executor still runs validated action JSON; native tool calling is not required.

Routing references: [free router](https://openrouter.ai/docs/guides/routing/routers/free-router), [provider constraints](https://openrouter.ai/docs/guides/routing/provider-selection), [errors and Retry-After](https://openrouter.ai/docs/api/reference/errors-and-debugging).

Screenshots, the task, visible link metadata, and recent actions are sent to the selected endpoint. An OpenAI-compatible protocol describes the HTTP format, not a dependency on OpenAI hosting.

```bash
npm start
```

Open **http://127.0.0.1:4317**, or run `npm run open` from another WSL terminal for an app-style control window. Chrome launches for the agent only after you confirm a task.

Try: **Search for how rainbows form and briefly report what you found.**

Review the interpretation, choose **Confirm & start**, and watch the activity log and latest browser observation. If Google needs consent or a CAPTCHA, handle it manually in the dedicated browser and reply in the control window. The agent does not open external results; report source links are available for you to open yourself.

## Stop and limits

- The Stop button cancels model requests, waits, and subsequent actions. Already-dispatched input cannot be undone; pressed mouse buttons and keys are released.
- **Ctrl+Alt+Escape** is registered system-wide through a small Windows helper while the server runs. If Windows interop or registration is unavailable, the UI identifies the shortcut as window-only. Stop and terminal **Ctrl+C** remain available.
- Defaults: 25 decisions, 3-minute task timeout, 5-second maximum agent-selected wait. Configure these in `.env`.
- Task confirmation is required. Navigation requests and document redirects are restricted to HTTPS `google.com` and `www.google.com`. Other Google subdomains are outside this early scope. Subresources such as images and scripts may use other hosts.
- Use the controlled tab for the agent; manual interaction with that tab can change what it sees. Your other browser windows remain separate.

## Screenshots

The agent starts with an observation. Meaningful actions are followed by a bounded settling wait and a new screenshot; navigation/load events help with timing. The model can request `wait(ms)` for another observation after an interruptible delay. Cursor-only movement reuses the last image unless navigation changed the page. There is no fixed screenshot timer or continuous screen recording. Captures are of the browser viewport, not the whole desktop, with CSS coordinates fixed at 1100 × 760.

## Browser bridge

```bash
npm run doctor
npm run smoke
```

`doctor` checks browser discovery, model configuration, and an already-running debug endpoint. `smoke` launches the dedicated browser without a model call, moves its visual cursor, captures Google, and saves `.runtime/bridge-smoke.jpg`. It closes the controlled tab afterward; the dedicated browser window/profile can remain for reuse.

The default debug endpoint is `http://127.0.0.1:9227`. Windows-to-WSL UI access and WSL-to-Windows debug access are different connections. If the latter fails, check your WSL networking configuration. With a suitably configured mirrored network the localhost endpoint is intended to work. Otherwise configure a local forwarding route to Windows and set `CDP_URL` accordingly. The app does not change firewall rules or networking settings. Do not expose the debugging port to untrusted networks.

Optional `CHROME_PATH` is a Linux/WSL executable path. The Windows browser profile is `%LOCALAPPDATA%\UMIP7\ChromeProfile`; the control window has a separate `ControlProfile`. The bridge verifies that the debugging endpoint belongs to the expected profile before creating its tab.

## Source

| File | Purpose |
| --- | --- |
| `src/agent.js` | Session state, task confirmation, cancellation, limits, user replies, report and log handling |
| `src/browser.js` | Chrome launch, browser screenshots, input, navigation guard and cursor overlay |
| `src/cdp.js` | Small DevTools WebSocket client with command timeouts |
| `src/model.js` | Configurable vision model client, task interpretation and action prompts |
| `src/policy.js` | Action validation and URL policy |
| `src/http.js` | Local API, static assets, request-origin and token checks |
| `src/hotkey.js`, `scripts/hotkey.ps1` | Windows global Stop shortcut |
| `public/` | Responsive control window with live activity, observations and findings |

Session events and final reports are saved as append-only JSONL in `.runtime/sessions/`. The current screenshot is held in memory; screenshots are not routinely saved to disk. Logs persist but are not loaded as model memory for later tasks. `.env`, profiles, logs and screenshots are ignored by Git.

## Verification and current limits

```bash
npm run check
npm test
```

Tests cover URL/action rejection, confirmation, action-based capture timing, unobserved-source rejection, user pause/resume, cancellation, timeouts, step caps, HTTP serving, cross-origin request rejection, free-only routing, capability constraints, busy-provider retry limits, Retry-After, and stopping during backoff. They use fake browser/model adapters; they do not establish live model accuracy.

This development session could not launch Windows executables (`powershell.exe` returned EPERM) or bind a listening socket (`listen EPERM`). Consequently the Windows bridge, global shortcut, rendered UI, and a real model search still require verification from a normal WSL terminal. The files and API handler have been checked locally without network listeners. No benchmark success rate has been measured.

The early version does not control native Windows apps, use a real second OS cursor, open external result pages autonomously, or resume interrupted tasks after server restart. Consent/CAPTCHA detection depends on the vision model. The allowed domain is enforced by the browser bridge, while semantic task safety and report brevity also depend on model compliance. This is a development prototype, not a hostile-page isolation boundary.

Protocol references: [Chrome DevTools Page](https://chromedevtools.github.io/devtools-protocol/tot/Page/), [Chrome DevTools Fetch](https://chromedevtools.github.io/devtools-protocol/tot/Fetch/), and [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create).
