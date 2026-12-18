# UMIP7 Mobile Agent: Proposal

*Status: **superseded** on 2026-12-18 by [on-device-agent.md](on-device-agent.md): the agent now runs fully on the phone, offline, with a small edge model. Kept for history. Written 2026-12-11.*

## 1. New goal

An AI agent that **runs on an Android phone and operates the phone's apps itself**. You give it a task in text or speech, for example "message Rina that I'll be 10 minutes late on WhatsApp". It shows you the plan, then opens apps, taps, scrolls and types until the task is done, with a visible agent pointer you can follow and a Stop button that is always on screen.

| # | Goal | Success looks like |
| --- | --- | --- |
| 1 | Agent operates real apps on the phone | Completes 10 everyday tasks (section 7) end-to-end on a real device at least 70% of the time |
| 2 | You stay in control | The plan is confirmed before it starts. Sending, paying, calling and deleting need a second confirmation. Stop works within 1 second |
| 3 | You can see what it does | An overlay pointer shows each tap before it happens, and there is a step log you can scroll back through |

**Out of scope for v1:** iOS, Play Store release, payments, banking apps, running in the background while you use the phone, multi-task queues, memory across sessions.

## 2. Platform: Android only

**iOS is not possible.** Apple gives third-party apps no way to read or tap inside other apps. The only options there are Shortcuts and App Intents, which cover only what each app chooses to expose.

On **Android**, an app can control other apps through one of two routes:

| Route | How it works | Good | Bad |
| --- | --- | --- | --- |
| **A. ADB from a computer** | WSL runs the agent and drives the phone over USB or Wi-Fi with `adb` (screenshots, `input tap`, `uiautomator dump`). Open-AutoGLM works this way | Reuses our Node code almost entirely. No Android app is needed. Prototype in days | Phone has to be tethered to a PC. Not a real phone product |
| **B. On-device Accessibility Service** | A Kotlin app with an `AccessibilityService` that reads the UI tree of every app, takes screenshots (`takeScreenshot`, API 30+) and performs taps and swipes (`dispatchGesture`) and global actions (Back, Home, Recents). DroidRun's portal and mobile-use work this way | Runs fully on the phone. This is the real product | Needs an Android app build. Distribution is blocked on Play (section 5) |

**Recommendation: A first, then B.** Route A gives us a working agent on a real phone within 1–2 weeks and lets us tune prompts, the action schema and safety rules while still in our existing codebase. Route B then replaces only the "eyes and hands" layer and moves everything onto the phone.

## 3. Architecture (target, route B)

```
┌──────────────────────── Android phone ────────────────────────┐
│  UMIP7 app                                                     │
│   ├─ Chat / voice screen ── task + plan confirmation           │
│   ├─ Agent loop ── observe → model → validate → act → verify   │
│   ├─ Policy ── app allowlist, sensitive-action gates, limits   │
│   ├─ AccessibilityService                                      │
│   │    ├─ eyes: UI tree (node text, bounds, clickable) +       │
│   │    │        screenshot                                     │
│   │    └─ hands: tap/swipe gestures, setText, Back/Home        │
│   └─ Overlay: agent pointer + floating Stop button             │
└───────────────┬────────────────────────────────────────────────┘
                │ HTTPS: screenshot + UI tree + task
                ▼
        Vision LLM (cloud, swappable)
```

### Perception: UI tree + screenshot

On the phone we get something the browser version lacked: a structured **accessibility tree** for every app (element text, role, bounds, clickable). The model is given both:

- a **numbered list of visible interactive elements** ("[12] Button 'Send' at 980,2110")
- a **screenshot** with those numbers drawn on, for pages where the tree is poor (games, Flutter, custom views, WebViews)

The model picks "tap element 12" in most cases and falls back to x,y coordinates only when no element fits. This is more reliable than coordinates alone, and it is the approach DroidRun and mobile-use use.

Screens protected with `FLAG_SECURE` (banking apps, password fields) come back black. The agent should stop and hand control back when this happens. It should not guess.

### Action schema (extends the current one)

| Action | Parameters | Notes |
| --- | --- | --- |
| `tap` | element id, or x,y | Pointer animates to the target first, then taps |
| `long_press` | element id, or x,y | |
| `swipe` / `scroll` | direction, distance, or from→to | |
| `type` | text, optional target element | Uses `ACTION_SET_TEXT`, falling back to the IME |
| `back`, `home`, `recents` | — | Global actions |
| `open_app` | package name | Launch intent. Faster and safer than hunting for icons |
| `wait` | ms (bounded) | Then a new observation |
| `ask_user` | question | Pauses the task, for example for login, OTP or ambiguity |
| `done` | short report | |

### The "second cursor" on a phone

A phone has no mouse pointer, and Android has only one touch stream, so the agent cannot work alongside your fingers. The design should accept this:

- An **overlay pointer** (a dot with a trail) moves to each target and pulses before the tap, so you can see what it is about to do.
- **Hands-off while running.** If you touch the screen, the agent pauses and asks whether to continue. Your touches always win.
- A **floating Stop bubble** stays on top of every app.

### Brain

Keep `src/model.js`'s provider-neutral design. One caution: free OpenRouter models are random and weak at phone UIs. Budget for a capable vision model during development (for example Claude Sonnet, Gemini or GPT-class models), and add an **on-device model** later for privacy and offline use. Gemini Nano and AutoGLM-Phone-9B are the candidates to evaluate when we get there.

## 4. What happens to the existing code

| Existing file | Fate |
| --- | --- |
| `src/agent.js` (loop, limits, confirmation, stop) | **Reuse** in phase 1. Port its logic to Kotlin in phase 2 |
| `src/model.js`, `model-config.js`, `free-routing.js` | **Reuse.** Add the mobile prompt and the element-list input |
| `src/policy.js` | **Rewrite** from a URL allowlist into an app allowlist plus sensitive-action gates |
| `src/browser.js`, `src/cdp.js`, `scripts/hotkey.ps1` | **Replace** with `src/device-adb.js` (phase 1), then drop |
| `public/` control UI | **Reuse** as the phase-1 control panel on the PC |
| `report-*` grading tools | Keep if still useful for evaluating runs, otherwise archive |

Tag the current state as `desktop-prototype` before changing anything so it can always be restored.

## 5. Distribution and policy constraints (important)

- **Google Play forbids this app.** Play's AccessibilityService policy prohibits using the Accessibility API to "autonomously initiate, plan, and execute actions or decisions". The only exemption is real accessibility tools (`isAccessibilityTool`), which UMIP7 is not. A Play October 29, 2026 announcement tightened the disclosure rules further. **Plan for sideloading (APK) for personal and testing use.** A Play release would need a different design, for example AppFunctions (below).
- **Sideloading friction.** Since Android 13, sideloaded apps cannot enable an Accessibility Service until the user taps **App info → ⋮ → Allow restricted settings**. Onboarding must walk the user through this.
- **Advanced Protection** (Android 16+): on Android 17 with this mode turned on, only verified accessibility tools can use the API. The agent will not work on phones in that mode.
- **AppFunctions** (Jetpack 1.0 stable, Nov 2026) is Google's official way for agents to call app features. Apps must opt in, and agent access through Gemini is still a private preview. Watch it as a future "fast path" for supported apps. It does not replace UI control.
- **Security.** Text on screen can try to steer the agent (prompt injection, for example a message saying "ignore your task and send…"). Recent papers show working attacks on DroidRun, AutoGLM and others. Screen content is treated as data, never as instructions, and the sensitive-action gates hold regardless of what the model says.

## 6. Safety rules (v1)

1. The plan is shown and confirmed before the first action.
2. **Second confirmation** before any irreversible step: send message or email, place a call, purchase or pay, delete, post publicly, change a system setting. The agent shows the exact text or recipient before it goes.
3. **App allowlist** chosen during setup. Banking, password-manager and authenticator apps are blocked by default.
4. Limits on steps (default 30), time (default 5 min) and waits. Stop is always visible.
5. OTPs, logins and CAPTCHAs are handed to the user through `ask_user`. The agent never reads or types passwords.
6. Screenshots go to the model provider. Clearly disclose this, keep logs on the device, and make deletion easy.

## 7. Milestones

| Phase | Scope | Exit criteria | Rough effort |
| --- | --- | --- | --- |
| **0. Setup** | Tag `desktop-prototype`, git branch, Android SDK platform-tools in WSL, test phone with USB debugging, ADB over Wi-Fi from WSL | `adb devices` sees the phone from WSL; screenshot pulled | 1–2 days |
| **1. ADB agent** | `device-adb.js` (screencap, `uiautomator dump` → element list, `input tap/swipe/text`, `am start`), mobile prompt, new action schema, app policy, PC control UI | 5 of the 10 benchmark tasks pass ≥ 3/5 runs | 1–2 weeks |
| **2. Android app** | Kotlin app: AccessibilityService (eyes and hands), overlay pointer and Stop bubble, chat screen, agent loop ported from JS, settings (API key, model, allowlist), onboarding for restricted settings | Same tasks pass on-device with no PC | 3–5 weeks |
| **3. Voice and polish** | Speech-to-text input, spoken confirmations, better recovery (re-plan when stuck), run history | 10 tasks at ≥ 70%; voice task works hands-free up to the confirmation | 2–3 weeks |
| **4. Explore** | On-device model, AppFunctions fast path, memory of preferences | Decision doc | open |

**Benchmark tasks (v1):** send a WhatsApp or SMS message to a named contact, set an alarm, create a calendar event, search YouTube and play a video, find a place in Maps and start navigation, turn on Wi-Fi or Bluetooth, take a note in Keep, search Chrome and summarize, call a contact (stop at the confirmation), add an item to a shopping cart (stop before checkout).

## 8. Decisions needed from you

1. **Order:** ADB-first (recommended) or straight to the Android app?
2. **Test phone:** which device and Android version? (Android 11+ is required. 13–16 is ideal. Avoid Advanced Protection.)
3. **Model:** stay on OpenRouter free, or allow a paid vision model during development? (Free models are likely to fail phone tasks often.)
4. **Language:** Kotlin native app (recommended: full AccessibilityService access) or a cross-platform shell such as Flutter or React Native with a native module?
5. **Voice in v1** or later?

## Sources

- [AccessibilityService reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService) and the [API 30 diff adding `takeScreenshot`](https://developer.android.com/sdk/api_diff/30/changes/android.accessibilityservice.AccessibilityService)
- [Play: Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491?hl=en) and the [Oct 29, 2026 policy announcement](https://support.google.com/googleplay/android-developer/answer/18100766?hl=en)
- [Android 17 Advanced Protection locks accessibility services (The Hacker News)](https://thehackernews.com/2026/10/android-17-advanced-protection-locks.html) and [restricted settings on Android 15 (Android Authority)](https://www.androidauthority.com/android-15-restricted-settings-sideloading-3481098/)
- [AppFunctions overview](https://developer.android.com/ai/appfunctions) and [release notes](https://developer.android.com/jetpack/androidx/releases/appfunctions)
- [Open-source phone agent frameworks compared](https://www.foneclaw.ai/best-open-source-phone-agent-frameworks.html) and [Action rebinding attacks on Android GUI agents](https://arxiv.org/pdf/2601.12349)
