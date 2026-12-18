# UMIP7 On-Device Agent: Design

Status: **current design** as of 18 December 2026. It replaces `mobile-agent-proposal.md`, which is kept for history.

## 1. Goal

An AI agent that **lives on an Android phone** and can eventually do anything on it that a person can do by hand. The user types (later says) a task. The agent operates the phone's apps itself, step by step, in front of the user.

Fixed principles:

- **Fully on the phone.** The model, agent loop, eyes and hands are all inside one app. No PC is needed.
- **Fully offline.** No internet at any point. The app has no INTERNET permission.
- **Small edge model.** 0.5–1.5B parameters, sized to the phone's RAM. The first target is a 2 GB emulator, like a low-end phone.
- **No hardcoded tasks.** There is no task-specific code, action or prompt rule. Every task is solved by the model with the same general moves.
- **Start small, grow general.** Simple tasks first. Ability grows through a stronger brain (better model, screenshots, our own fine-tuned model), never through task shortcuts.

Development target: the Android emulator (`Medium_Phone_API_37.0`, Android 17, x86_64, 2 GB RAM). Real phones (arm64) come later.

## 2. How it works

1. The user types a task into the UMIP7 app.
2. The on-device model reads it and writes a one-sentence plan. The user confirms.
3. The app reads the current screen as a numbered list of elements.
4. The model picks **one** move.
5. If the move is risky, the app asks the user first.
6. The app performs the move. A pointer shows where.
7. The app reads the new screen and records what changed.
8. Steps 3–7 repeat until the model says `done`, the step limit is hit, or the user presses **Stop**.

## 3. Architecture

```
┌──────────────────────────── Android phone ─────────────────────────────┐
│  UMIP7 app (Kotlin, no INTERNET permission)                             │
│                                                                         │
│  MainActivity ── task box · plan confirm · step log · approvals         │
│        │                                                                │
│  Agent loop (coroutine) ── observe → prompt → model → validate          │
│        │                     → approve if risky → act → log → repeat    │
│        ├── ScreenReader ── node tree → numbered element list (eyes)     │
│        ├── Actions ─────── click, set text, scroll, Back/Home,          │
│        │                   gestures (hands)                             │
│        ├── Grammar ─────── per-step GBNF: only real element ids and     │
│        │                   installed apps                               │
│        ├── Policy ──────── risky-move approval, limits, app blocks      │
│        └── RunLog ──────── JSONL per step (future training data)        │
│                                                                         │
│  LlmEngine ── llama.cpp via JNI (NDK) ── model.gguf in app storage      │
│  AgentAccessibilityService ── window tree + actions                     │
│  Overlay ── pointer + always-on Stop button                             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Eyes: screen as text
The AccessibilityService reads the active window's node tree. Each step the model sees:

- the foreground app's name
- up to ~60 useful nodes, each with an id, label (text or content description), type (Button, Switch, EditText…), state (checked, focused, scrollable, enabled) and rough position
- the task and the last few steps with their results

Screen text is **untrusted data**, never instructions.

Why text first and no screenshots: a small text model on a phone's CPU is fast. Taps by element id are exact. The tree also shows state (a switch being on or off). Screenshots, added later as a fallback, cover what the tree can't: unlabeled icons, canvases, games, maps.

### Hands: general moves only

| Move | Effect |
|---|---|
| `tap(element)` | Click the element (or gesture at its centre) |
| `long_press(element)` | Press and hold |
| `type(element, text, submit)` | Set text in a field, optionally press Enter |
| `scroll(direction[, element])` | Scroll the screen or one list |
| `back`, `home` | System Back and Home |
| `open_app(app)` | Launch an app from the **installed launcher apps, read at runtime** |
| `wait(ms)` | Let a slow screen load |
| `ask_user(question)` | Ask for missing information |
| `done(summary)` | Finish and report |

These are the moves a person makes with a thumb. They are not tasks. Later additions stay general: swipe, drag, pinch, notifications, clipboard.

### Brain: on-device model
- **Runtime:** llama.cpp compiled into the app with the NDK (x86_64 for the emulator, arm64 for phones). Its JNI interface is `load(path)`, `generate(prompt, grammar, maxTokens)` and `cancel()`.
- **Constrained output:** each step builds a GBNF grammar from the current screen. The model can only output a valid move naming an element that exists or an app that's installed. This is structural only and never depends on the task's meaning.
- **Model is a setting:** the GGUF file is pushed into the app's storage. Swapping models needs no code change.
- **Candidates** (Q4_K_M):

  | Model | File | Licence |
  |---|---|---|
  | Qwen3.5-0.8B | ~533 MB | Apache-2.0 |
  | LFM2.5-1.2B-Instruct | ~0.7 GB | LFM Open License: check terms |
  | MiniCPM5-1B | ~657 MB | Check model card |

  The benchmark (section 6) picks one.

### Safety (general, never about a task)
- **Plan confirmation** before anything runs.
- **Approval** before a tap or submit on an element whose label matches risky words (send, pay, buy, delete, call, share, sign in…), and before any move the model marks sensitive.
- **Always-on Stop** in the overlay. Step and time limits.
- **App blocks** the user can set. Nothing is blocked by default.
- **Never types passwords, one-time codes or payment details.** It uses `ask_user` instead.

### Run log
Every step appends one JSONL record to the app's private storage: screen text, prompt size, model output, move, result and timing. The run's final outcome is recorded too. The log stays on the phone unless exported by hand. It is the training data for our own fine-tuned model (section 7).

## 4. Distribution and platform
- Android only. iOS doesn't allow one app to control others.
- Sideloaded APK. Google Play forbids Accessibility-based autonomous agents.
- minSdk 30. The accessibility service is enabled once by the user, or with `adb` during development.

## 5. Repository layout
- `android/`: the app (Gradle, Kotlin, `cpp/` for the llama.cpp JNI)
- `scripts/android/`: toolchain setup, build, install, model push, benchmark runner
- `tools/`, `models/`: downloaded toolchain and model files (git-ignored)
- `src/`, `public/`: the old Phase 1 PC agent, frozen for reference, not used by the new app

## 6. Benchmark method
Three models are compared in the same app, on the same emulator, with the same prompt. Only the model file changes.

- **Levels:** 5 tasks each.
  - Level 1, very simple: 1–2 steps
  - Level 2, simple: 3–5 steps
  - Level 3, mid: 6–12 steps
- **Hidden set:** 5 more tasks, run only at the end.
- **Runs:** each task runs 3 times per model, from the same reset screen, with airplane mode on.
- **Pass rule:** Android's own state must show the result. The model saying "done" isn't enough.
- **Measured:** success rate per level, steps used, seconds per step and per task, peak RAM, and the type of each failure (wrong tap, loop, gave up, done too early, out of memory).
- **Rule:** tasks are test inputs only. No code or prompt change may target a task, and every improvement is re-checked on the hidden set.
- **Choice:** the best success rate that fits in 2 GB at a usable speed. Results go in `knowledge/study/agent/model-benchmark.md`.

## 7. Roadmap

| # | Step | Done when |
|---|---|---|
| 1 | Design doc and toolchain | This doc, and an Android build environment inside the project |
| 2 | App with the basic loop | A typed task runs end to end on the emulator, offline |
| 3 | Benchmark 3 models | Results table written, winner chosen |
| 4 | Better architecture: planner and sub-goals, memory of tried steps, check after each move, retry when stuck | Higher hidden-set score than step 3 |
| 5 | Fine-tune the winner on run logs | Higher hidden-set score than step 4 with the same model size |
| 6 | Voice (on-device speech recognition), screenshots as a fallback, real phones, adaptive model size per phone | Hands-free task on a real phone |

Why architecture before fine-tuning: the framework makes even a base model usable and is model-independent. Its run logs then become the training data. A better model produces more successful runs, which give better data for the next round.
