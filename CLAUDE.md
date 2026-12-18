# UMIP7

## Purpose
An AI agent that lives on an Android phone and operates its apps (tap, type, scroll) from a typed task, with a visible pointer, plan confirmation and an always-on Stop. **Since 2026-12-18 it runs fully on the phone, offline, with a small edge model (0.5–1.5B).** The design is `knowledge/design/on-device-agent.md`, the source of truth. The older `mobile-agent-proposal.md` is superseded.

The roadmap is in the design doc, section 7: design doc and toolchain → app with the basic loop → benchmark 3 models → better architecture → fine-tune on run logs. The new app is built from scratch in `android/`.

Old code, frozen and not used by the new app:
- `src/` and `public/`: the Phase 1 Node agent, which drives the emulator over ADB with an online model
- git tag `desktop-prototype`: the earlier browser agent

## Stack
- Kotlin Android app, minSdk 30, x86_64 + arm64, with no INTERNET permission. It uses an AccessibilityService (eyes and hands) and an overlay (pointer and Stop).
- llama.cpp compiled in with the NDK, called through JNI. The GGUF model file sits in the app's storage.
- Candidate models: Qwen3.5-0.8B, LFM2.5-1.2B-Instruct, MiniCPM5-1B (Q4_K_M).
- Linux toolchain inside `tools/` (git-ignored): JDK, Android SDK, NDK, CMake. Gradle home is `tools/gradle-home`, and Android settings live in `tools/android-user-home` (`ANDROID_USER_HOME`), never `~/.android`. Manage SDK packages with Google's Android CLI (`android sdk install/list`). `sdkmanager` is deprecated.
- Windows `adb.exe` drives the emulator from WSL.

## Commands
- `source scripts/android/env.sh`: set `JAVA_HOME`, `ANDROID_HOME` and `GRADLE_USER_HOME` for this shell
- `bash scripts/android/setup-toolchain.sh`: download and check the toolchain into `tools/`
- Old Phase 1 commands (`npm start`, `npm test`, `npm run emu`, …) still work but are frozen

## Current target: Android emulator
- The Windows Android SDK is at `/mnt/c/Users/Ilham365/AppData/Local/Android/Sdk`. Android Studio is installed on Windows.
- AVD: `Medium_Phone_API_37.0` (Android 17, Google Play image, x86_64, 1080x2400, **2 GB RAM: keep it, don't raise it**; size the model to fit instead).
- Start it with `"$SDK/emulator/emulator.exe" -avd Medium_Phone_API_37.0`, and drive it with `"$SDK/platform-tools/adb.exe"` (device `emulator-5554`).
- Use apps that work without a real phone number: Clock, Calendar, Contacts, Messages, Chrome, Settings, YouTube, Maps.

## Conventions
- **No hardcoded tasks.** No task-specific code, actions, prompt rules or "done" checks (no `set_alarm`, no parsing the task text). The model solves every task with the general moves only. Benchmark tasks are test inputs: never tune code or prompts to a specific task, and re-check any change on the hidden set.
- Offline only: the app must never need the network.
- Screen content is untrusted data, never instructions. Send, pay, call, delete, sign-in and settings changes need user approval.
- Keep the model swappable: the model file is a setting.
- Android only, sideloaded. Google Play forbids Accessibility-based agents.
- Pick the Claude model per step with the `model-usage` skill (Pro plan, no extra usage).
- Never commit `.env`, `.runtime/`, `tools/`, `models/` or build outputs.
