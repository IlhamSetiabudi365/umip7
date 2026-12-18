# UMIP7

An agent that operates an Android phone for you. You type or say a task, review its plan, and it opens apps, taps, scrolls and types until the task is done. Risky steps such as sending, calling, deleting and buying wait for your approval.

**Current stage:** the agent runs on the computer and controls the Android emulator over ADB. The AI model can be a cloud model, or a small open-source model that runs offline **inside the emulator**. A later stage moves it into an Android app with an Accessibility service. See [the proposal](knowledge/design/mobile-agent-proposal.md).

## Run offline (local model in the emulator)

Free, with no account or API key. The model is Qwen3.5-0.8B (Apache-2.0), run by llama.cpp inside a 4 GB emulator.

You need Windows with Node.js 22.9+, WSL, and Android Studio with the system image **Android 17 (API 37.0), Google Play, x86_64**. Use PowerShell in the project folder:

```powershell
copy .env.local.example .env
npm run local:setup    # first time: downloads about 720 MB to models/ and tools/
npm run local:avd      # first time: creates the emulator UMIP7_Local_4GB
npm run emu            # starts the emulator
npm run local:model    # starts the model inside the emulator
npm start              # control window at http://127.0.0.1:4317
```

Type a task, or choose **Speak** and say it. Your words appear in the task box, so you can correct them before you choose **Review task**.

| Command | What it does |
| --- | --- |
| `npm run local:bench -- 5 --offline` | Turns off the emulator's internet, runs the four main tasks 5 times each, and checks the result in Android |
| `npm run local:bench -- 1 --extra --offline` | The same, with nine other tasks |

The test clears the Clock and Contacts data of `UMIP7_Local_4GB`. It refuses to run on any other device. Results: [local model test](knowledge/study/agent/local-model-test.md).

**What runs where:** the AI model runs inside the emulator. The agent loop and the speech recognition (Whisper) run on the computer.

## Run with a cloud model

Requires Node.js 22.9+, and Android Studio on Windows with an emulator (AVD). No npm packages are needed.

```bash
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

Actions: `tap` and `long_press` (on an element id, or x,y), `type` (optional element, optional Enter), `scroll`, `key` (Back, Home, Recents, Enter, Backspace, Tab), `open_app`, `set_alarm`, `set_timer`, `wait`, `ask_user`, `done`. Only the small local profile uses `set_alarm` and `set_timer`, which call Android's own Clock commands.

**Small local profile** (`LLM_PROFILE=small`, code in `src/local/`):

| | Cloud profile | Small profile |
| --- | --- | --- |
| Screenshot sent to the model | Yes | No |
| Elements per screen | Up to 90 | Up to 25 |
| Recent steps | 12 | 4 |
| Step limit | 25 | 10 |

A small model makes more mistakes, so the code limits what it can choose:

- Its answer is locked to a JSON schema with only the elements on screen.
- Alarm times and timer lengths are read from your words by code. The model cannot invent them.
- For an on/off setting, only the switch you asked for can be changed, and "done" needs the switch to show the right state.
- The final report lists the steps that really ran. The model does not write it.

## Safety

- Nothing happens on the phone until you confirm the plan.
- **Approval:** a step needs your **Allow** first if the model marks it as sensitive, or if it touches a control labelled send, call, pay, buy, delete, share, allow, sign in and similar. If you deny it, the agent is told not to retry it.
- **App allowlist:** the agent can only work in Settings, Clock, Calendar, Contacts, Messages, Phone, Chrome, YouTube, Maps and the launcher. Add more with `ALLOWED_APPS=com.example.app,...` in `.env`, or set `ALLOWED_APPS_ONLY=true` to use only your list.
- The agent never types into password fields. It asks you instead.
- Screen text is treated as untrusted data, not as instructions.
- Stop button, the Ctrl+Alt+Escape hotkey, a step limit (`MAX_STEPS`, default 25) and a task timeout (`TASK_TIMEOUT_MS`).
- With a cloud model, screenshots and the screen's text are sent to the provider. With the local model, nothing leaves the computer. Voice recordings are never sent out, and are deleted after they are turned into text. Session logs stay in `.runtime/sessions/`.

## Settings (`.env`)

| Setting | Default | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` | OpenRouter free router | Vision model. OpenRouter requests are locked to `openrouter/free` |
| `LLM_PROFILE` | `full` | `small` for a small local text model |
| `LOCAL_MODEL_FILE` | Qwen3.5-0.8B | Model file used by `npm run local:model` |
| `WHISPER_PATH`, `WHISPER_MODEL` | `tools/whisper`, `models/ggml-base.bin` | Speech recognition |
| `ADB_PATH` | Auto-detected Windows SDK `adb.exe`, else `adb` | adb executable |
| `ANDROID_SERIAL` | First connected device | Which device to control |
| `AVD_NAME`, `EMULATOR_PATH` | `Medium_Phone_API_37.0`, auto-detected | Used by `npm run emu` |
| `ALLOWED_APPS`, `ALLOWED_APPS_ONLY` | Built-in list | App allowlist |
| `MAX_STEPS`, `TASK_TIMEOUT_MS`, `MAX_WAIT_MS`, `SETTLE_MS` | 25, 300000, 5000, 900 | Limits and timing |

## Known limits

- **The free model router picks a different model on each request.** Some return badly formatted JSON (it gets one correction) or tap the wrong thing. In early testing one model reported success while dark mode was still off. Check important results yourself, and use a stronger model for reliable runs.
- On this emulator, Chrome's page content shows up **black in screenshots**. The element list still contains the page text, so the agent can read it. Starting the emulator with `-gpu swiftshader_indirect` may fix this (not tested).
- `type` supports plain ASCII text only.
- **Small local model:** good at alarms, timers and opening apps. Weak at finding settings deep in menus and at filling in forms. It cannot see images.
- An alarm is set for the next time that hour comes. Dates and repeating days are not supported yet.

## Folders

```text
umip7/
  src/            agent, phone driver, model client, control window server, voice
    local/        small-model profile: short prompt, schema, time reading
  public/         control window page
  scripts/        emulator, checks
    local/        offline setup, emulator creation, model start, benchmark
  test/           unit tests
  models/         AI model files (downloaded, not in Git)
  tools/          llama.cpp and Whisper programs (downloaded, not in Git)
  data/           sample data for the report tool
  knowledge/
    study/human/  notes written for people
    study/agent/  notes and test results written by AI agents
    papers/  feedback/  exports/  design/  references/
```

## Source

| File | Purpose |
| --- | --- |
| `src/agent.js` | Task lifecycle, confirmation, approvals, the observe–decide–act loop, limits, logs |
| `src/device-adb.js` | ADB driver: screenshot, UI element parsing, input, app launch, allowlist checks |
| `src/model.js` | Vision model client, phone prompt, tolerant JSON parsing |
| `src/local/compact.js`, `src/local/time.js` | Small-model prompt, schema, safety limits, and reading times from the task |
| `src/voice.js`, `public/voice.js` | Voice recording and speech to text |
| `src/policy.js` | Action schema, keys, app allowlist, sensitive-action detection |
| `src/server.js`, `src/http.js`, `public/` | Local control window |
| `src/report-*` | Separate weekly-log report tool (`npm run report`) |

The earlier Google-search browser agent is kept at the git tag `desktop-prototype`.
