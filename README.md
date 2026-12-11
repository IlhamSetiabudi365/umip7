# UMIP7

An agent that operates an Android phone for you. You type a task, review its plan, and it opens apps, taps, scrolls and types until the task is done. Risky steps such as sending, calling, deleting and buying wait for your approval.

**Current stage:** the agent runs in WSL and controls the Android emulator over ADB. A later stage moves it into an Android app with an Accessibility service. See [the proposal](knowledge/design/mobile-agent-proposal.md).

## Run

Requires Node.js 22.9+, and Android Studio on Windows with an emulator (AVD). No npm packages are needed.

```bash
cd /home/ilham365/projects/umip7
cp .env.example .env    # first time only, then add your LLM_API_KEY
npm run emu             # start the emulator and wait for it to boot
npm start               # control window at http://127.0.0.1:4317
```

Try: **Set an alarm for 7:30 AM**, **Turn on dark mode**, or **In Chrome, search for how rainbows form and tell me the first result's title**.

Choose **Review task**, read the plan, then **Confirm & start**. The control window shows the phone screen with a purple marker on the last tap. The emulator also shows each tap as a touch dot, because "Show taps" is on while a task runs.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run doctor` | Checks the model settings, adb and connected devices |
| `npm run smoke` | Connects to the phone and saves one screenshot plus its element list, without calling the model or tapping |
| `npm test` | Unit tests |
| `npm run check` | Syntax check |

## How it works

1. **Observe:** a screenshot (`screencap`) plus a numbered list of on-screen elements (`uiautomator dump`), with labels, types, positions and switch states.
2. **Decide:** the vision model gets the task, the element list, the screenshot and recent steps, and returns one JSON action.
3. **Check:** the action is validated against the schema, the current element ids and the safety policy.
4. **Act:** `adb shell input` performs it. Then the agent observes again.

Actions: `tap` and `long_press` (on an element id, or x,y), `type` (optional element, optional Enter), `scroll`, `key` (Back, Home, Recents, Enter, Backspace, Tab), `open_app`, `wait`, `ask_user`, `done`.

## Safety

- Nothing happens on the phone until you confirm the plan.
- **Approval:** a step needs your **Allow** first if the model marks it as sensitive, or if it touches a control labelled send, call, pay, buy, delete, share, allow, sign in and similar. If you deny it, the agent is told not to retry it.
- **App allowlist:** the agent can only work in Settings, Clock, Calendar, Contacts, Messages, Phone, Chrome, YouTube, Maps and the launcher. Add more with `ALLOWED_APPS=com.example.app,...` in `.env`, or set `ALLOWED_APPS_ONLY=true` to use only your list.
- The agent never types into password fields. It asks you instead.
- Screen text is treated as untrusted data, not as instructions.
- Stop button, the Ctrl+Alt+Escape hotkey, a step limit (`MAX_STEPS`, default 25) and a task timeout (`TASK_TIMEOUT_MS`).
- Screenshots and the screen's text are sent to the model provider. Session logs stay in `.runtime/sessions/`.

## Settings (`.env`)

| Setting | Default | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` | OpenRouter free router | Vision model. OpenRouter requests are locked to `openrouter/free` |
| `ADB_PATH` | Auto-detected Windows SDK `adb.exe`, else `adb` | adb executable |
| `ANDROID_SERIAL` | First connected device | Which device to control |
| `AVD_NAME`, `EMULATOR_PATH` | `Medium_Phone_API_37.0`, auto-detected | Used by `npm run emu` |
| `ALLOWED_APPS`, `ALLOWED_APPS_ONLY` | Built-in list | App allowlist |
| `MAX_STEPS`, `TASK_TIMEOUT_MS`, `MAX_WAIT_MS`, `SETTLE_MS` | 25, 300000, 5000, 900 | Limits and timing |

## Known limits

- **The free model router picks a different model on each request.** Some return badly formatted JSON (it gets one correction) or tap the wrong thing. In early testing one model reported success while dark mode was still off. Check important results yourself, and use a stronger model for reliable runs.
- On this emulator, Chrome's page content shows up **black in screenshots**. The element list still contains the page text, so the agent can read it. Starting the emulator with `-gpu swiftshader_indirect` may fix this (not tested).
- `type` supports plain ASCII text only.

## Source

| File | Purpose |
| --- | --- |
| `src/agent.js` | Task lifecycle, confirmation, approvals, the observe–decide–act loop, limits, logs |
| `src/device-adb.js` | ADB driver: screenshot, UI element parsing, input, app launch, allowlist checks |
| `src/model.js` | Vision model client, phone prompt, tolerant JSON parsing |
| `src/policy.js` | Action schema, keys, app allowlist, sensitive-action detection |
| `src/server.js`, `src/http.js`, `public/` | Local control window |
| `src/report-*` | Separate weekly-log report tool (`npm run report`) |

The earlier Google-search browser agent is kept at the git tag `desktop-prototype`.
