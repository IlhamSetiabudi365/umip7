# Computer-Use Agent: Project Plan

*Derived from the rough sketch: a browsing agent with a second cursor and a dedicated control window.*

## 1. Objective

Build a desktop agent that can **navigate, click and search on google.com using its own (second) cursor**, controlled from a **dedicated window** where the user gives tasks and watches a live task log.

The agent's code runs in **WSL** as a script and controls Windows through a bridge (section 3.4).

| # | Goal | Success looks like |
| --- | --- | --- |
| 1 | Agent operates google.com through a second cursor | Given "search for X and briefly report what you found", the agent searches and reports its findings without touching the user's real cursor |
| 2 | Dedicated window for prompting and logging | User can type a task, confirm it, see what the agent is doing right now, and review the full session history |

**Out of scope for v1:** sites other than google.com, multi-task queues, voice input, persistent memory across sessions, running without user confirmation.

**Search findings report:** after searching, show a short report in the control window: 2–4 sentences or up to 3 bullets answering the user's request, with links to the relevant results. For this early Google-only stage, use the visible search-result snippets and on-page information; clearly label the report as based on search results, without claiming to have read the linked pages. If the results do not answer the request, state that limitation instead of guessing. Opening and reading external result pages is a later extension.

## 2. Key decisions to make early

The sketch leaves a few things open (the "?" marks around the screenshot and brain). These decide the whole build, so settle them first.

| Decision | Options | Recommendation |
| --- | --- | --- |
| What is the "second cursor"? | (a) OS-level overlay and synthetic mouse events; (b) a controlled browser instance with an injected visual cursor; (c) a separate virtual display or VM | **(b) for v1.** Windows has one real system cursor, so (a) would fight you for it. A Windows Chrome window driven from WSL over the DevTools Protocol gets its own independent cursor and never touches yours. |
| How does the agent "see"? | Screenshot of the page vs. DOM/accessibility tree vs. both | **Screenshot as primary** (matches your sketch), with page URL and title as extra context. Add DOM hints later if accuracy is poor. |
| Which model? | Any vision-capable model | Pick one vision model behind a thin interface so it can be swapped. |
| Desktop app or web app for the control window? | Electron/Tauri desktop app vs. browser-based UI | **Local web UI served from WSL** opened as an app-style Windows window. Windows reaches WSL on localhost by default, so no extra shell is needed. |

## 3. How it works (the sketch, made explicit)

### 3.1 Perception-action loop (right side of the sketch)

Display → screenshot when needed (IMG) → Brain (model) → action → Cursor or Keyboard → wait for the expected effect → observe when needed → repeat.

1. **Capture:** take an initial screenshot of the controlled browser viewport when the task starts.
2. **Think:** send the screenshot, the task, and a short history of past actions to the model.
3. **Act:** the model returns one structured action. The executor performs it with the agent cursor or keyboard.
4. **Observe when needed:** after a meaningful action, wait for its expected effect, then capture again to verify what happened. Browser events such as navigation or page load help time the capture. The agent can request an additional observation after a chosen wait if the page is still loading or the result is unclear. Loop until the model says the task is done, a step limit is hit, or the user stops it.

&#91;embedded content: perception-action loop · 6 parts\]

Screenshots are taken when needed rather than continuously or at a fixed interval. Each model decision produces one validated action; a new screenshot is required before another decision that depends on a changed page. Moving only the visual cursor usually does not require another screenshot.

**Observation timing:** the agent chooses additional wait durations within a configured maximum. After submitting a search or navigating, use browser load events with a bounded timeout before capturing; after scrolling, allow a brief settling period. A `wait` action means "wait this long, then capture and reassess." All waits remain interruptible by Stop and count toward the task timeout. The agent cannot detect unexpected visual changes between observations; browser events can trigger a fresh capture when the page changes through navigation, but do not replace screenshot-based verification.

### 3.2 Action schema

Keep the model's output small and strictly validated.

| Action | Parameters | Executed by |
| --- | --- | --- |
| `move` | x, y | Cursor |
| `click` | x, y, button | Cursor |
| `scroll` | dx, dy | Cursor |
| `type` | text | Keyboard |
| `key` | key name (Enter, Tab…) | Keyboard |
| `navigate` | url (google.com only in v1) | Browser |
| `wait` | ms (bounded, interruptible delay followed by a fresh screenshot) | Executor |
| `done` | summary (for search tasks: short findings report, source links, and any evidence limitations) | Agent loop |
| `ask_user` | question | Control window |

Every action also carries a one-line `description` ("Clicking the search box"). That text feeds the task log directly.

### 3.3 Session flow (middle column of the sketch)

| State | What happens | UI |
| --- | --- | --- |
| **Off** | Agent not running | Nothing visible |
| **Greeting** | User turns the agent on. Window appears, agent says hi, asks for input | Window open, input box focused |
| **Interpreting** | Input is processed and the agent icon appears | Icon visible, "Understanding your request…" |
| **Awaiting confirmation** | Agent restates what it will do and asks the user to confirm | Confirm / Edit / Cancel buttons |
| **Running** | Loop from 3.1 executes. Icon flickers/moves as proof of life | Icon animated, agent cursor moving, log streaming |
| **Finished** | Task done, agent stops and waits for the next input | Short findings report with source links for search tasks, summary saved in log, input box re-enabled |
| **Stopped / Error** | User pressed Stop, or step limit or failure reached | Reason shown in log |

&#91;embedded content: session states · 7 states\]

Cancelling at the confirmation step returns to the greeting; a finished or stopped task does too.

### 3.4 Running in WSL, controlling Windows

The agent loop runs as a script in WSL and reaches into Windows through a bridge for everything Linux cannot do: launching Chrome, taking screenshots and sending input.

| Backend | Controls | How WSL reaches it | Second cursor | Phase |
| --- | --- | --- | --- | --- |
| **A. Chrome DevTools Protocol** | One Windows Chrome window with a clean profile | The script starts `chrome.exe` through interop with `--remote-debugging-port` and `--user-data-dir`, then connects over WebSocket | Yes: an injected cursor in the page, and your real cursor never moves | v1 |
| **B. Windows helper** | Any Windows window: screenshots, window list, mouse, keyboard | The script runs `powershell.exe` calling Win32 `SendInput` and screen capture | Overlay only: `SendInput` moves the real cursor, so no mouse use during a run | Later |
| **C. Window messages** | One known window | `PostMessage` to the window handle | Yes, but many apps, Chrome included, ignore it | Skip |

&#91;embedded content: WSL and Windows split · 7 parts\]

The loop and the UI server stay in WSL; only Chrome, the optional helper and the control window live on Windows.

**How the bridge works**

1. **Interop starts Windows programs.** From WSL the script runs `chrome.exe` and `powershell.exe` directly and converts paths with `wslpath`.
2. **Backend A connects over localhost.** With WSL2 mirrored networking (`networkingMode=mirrored` in `.wslconfig`), 127.0.0.1 is shared, so the script reaches Chrome's debug port directly. Without it, use the Windows host IP and a port proxy.
3. **Backend B uses one long-lived helper.** Starting PowerShell for every action adds delay, so start it once and send it commands over stdin.
4. **One coordinate space.** Capture and click at the same scale and account for Windows display scaling, or clicks land off target.
5. **The control window stays simple.** The UI server in WSL serves a local page, and Windows opens it in an app-style Chrome window with `cmd.exe /c start`.

**Risks specific to this setup**

- Recent Chrome versions ignore the debug port on the default profile, so always use a separate `--user-data-dir`.
- Without mirrored networking, the debug port can be unreachable from WSL until a port proxy is set up.
- Elevated (admin) windows ignore input from a non-admin helper, so backend B cannot control them.
- Backend B moves the real cursor, so you cannot use the mouse while it runs.

## 4. Control window design (left side of the sketch)

The wireframe shows a main window with a wide bar across the top, a middle input bar, an agent icon in the bottom-right, and one more bar below the window. Proposed mapping, to be confirmed against your intent:

| Sketch element | Proposed role |
| --- | --- |
| Top wide bar | Status line: current state and the action being performed right now |
| Middle bar | Task input (prompt box), shown in the greeting state |
| Agent icon (bottom right, purple dot) | Agent presence indicator: appears after input, animates while working, idles when waiting |
| Diamond next to the icon | Pointer/speech cue from the agent. Treat as the agent's message bubble or the second cursor shape (decide when prototyping) |
| Bar below the window | Task log strip or persistent prompt bar for follow-up tasks |

&#91;embedded content: control window wireframe · 4 parts\]

This is a first reading of your sketch; the diamond and the bottom bar are the two guesses to confirm.

**Task log entry format:** timestamp · step number · description · status (pending / done / failed) · optional thumbnail of the screenshot at that step.

## 5. Components

| Component | Responsibility |
| --- | --- |
| **Control window (UI)** | Prompt input, confirmation dialog, status, task log, Stop button |
| **Orchestrator** | Owns session state machine and the perception-action loop |
| **Windows bridge** | Runs in WSL: launches Windows Chrome, drives it over CDP, takes screenshots; a PowerShell helper handles other windows |
| **Agent cursor overlay** | Draws the second cursor and animates movement and clicks |
| **Executor** | Turns validated actions into cursor and keyboard events |
| **Model client** | Builds prompts, calls the model, parses and validates the action |
| **Safety layer** | Domain allowlist, confirmation gate, step limit, kill switch |
| **Log store** | Append-only session log shown in the UI and saved to disk |

&#91;embedded content: component map · 8 parts\]

The UI, the log store and every worker connect only through the orchestrator, so each can be replaced independently.

## 6. Safety and control

- **Confirmation before acting:** the agent restates its understanding of the task and waits for an explicit confirm (matches your step 4).
- **Domain allowlist:** navigation outside google.com is blocked in v1.
- **Always-visible Stop button** and a global hotkey that halts the loop immediately.
- **Step cap** (for example 25 steps) and a timeout per task.
- **Pause for risky moments:** if the model wants to log in, enter personal data or accept a purchase or consent prompt, it must use `ask_user`.
- **Separate profile:** the controlled browser uses a clean profile, with no saved logins or cookies from the user's main browser.

## 7. Milestones

| Phase | Deliverable | Done when |
| --- | --- | --- |
| **0. Spike** (1–2 days) | WSL script launches Windows Chrome, connects over CDP, takes a screenshot, shows an injected cursor moving on google.com | You can script "move, click, type" and see a second cursor |
| **1. Agent loop** (3–5 days) | Model client, action schema, executor, step cap, short findings report | A fixed test request like "search for weather in Paris and briefly report what you found" completes autonomously and produces a concise report supported by visible results |
| **2. Control window** (3–5 days) | Greeting, input, confirmation, status, live task log | Full session flow from section 3.3 works with the real loop |
| **3. Agent presence** (2 days) | Icon animations and cursor polish | User can tell at a glance if the agent is idle, thinking or acting |
| **4. Safety and hardening** (2–3 days) | Allowlist, kill switch, error handling, retries | Fault injection tests pass (see below) |
| **5. Test and ship v1** (2–3 days) | Task test suite, packaging | 90%+ success on the benchmark task set |

Durations are rough estimates for one developer.

## 8. Testing

- **Benchmark task set (20–30 tasks):** simple search + short findings report, search + scroll + report, search + click second results page + report, image search, ambiguous prompt, impossible task. External result-page navigation is excluded from this early stage.
- **Report checks:** findings answer the request, stay within the short format, include relevant result links, distinguish search snippets from full-page reading, and acknowledge insufficient evidence.
- **Metrics:** task success rate, steps per task, time per task, number of mis-clicks.
- **Fault cases:** page loads slowly, cookie banner or consent popup appears, model returns an invalid action, network drops, user presses Stop mid-click.
- **UI checks:** every state in 3.3 is reachable and shows the right controls.

## 9. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Click coordinates are off (model vision error) | Wrong element clicked | Scale screenshots consistently, verify after each action, allow one retry |
| Google shows consent popups or CAPTCHAs | Agent stalls | Detect and hand control to the user via `ask_user` |
| Latency per step feels slow | Poor UX | Stream log updates, show "thinking" state, keep screenshots small |
| Second cursor impossible at OS level | Rework | Choose the controlled-browser approach up front |
| Google UI changes | Brittle behavior | Rely on vision rather than hard-coded selectors |

## 10. Open questions for you

1. Should WSL control only a dedicated Windows Chrome window (backend A), or any Windows app (backend B)?
2. What does the diamond next to the icon mean: speech bubble, pointer, or something else?
3. Is the bottom bar a second prompt input or a log strip?
4. Is confirmation required for every task, or only for ones that change something?
5. Should the log persist between sessions?
6. Do you run WSL2 with mirrored networking (Windows 11 22H2 or later)? If not, the bridge needs a port proxy.
7. Should the WSL script be Python or Node?
