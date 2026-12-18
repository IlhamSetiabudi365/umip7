# First on-device runs (18 December 2026)

These are first smoke tests of the new app, **not the benchmark**. Each model got one or two tries on one or two tasks.

**Setup**
- **App:** branch `feat/on-device-app`, llama.cpp b13435 inside the app, x86_64.
- **Emulator:** `Medium_Phone_API_37.0` with airplane mode on and the network checked down. The app has no INTERNET permission.
- **Emulator RAM:** the AVD config says 2 GB, but the emulator starts with **4 GB** (`hardware-qemu.ini`), so about 2.1 GB is free.

## What works
- The model loads in the app (1.4 s for Qwen3.5-0.8B) and runs fully offline.
- The screen is read as an element list, and the moves run: tap, open app, scroll.
- **Safety:** the plan is confirmed first, the overlay shows status, Stop works, and a risky tap ("Share image") waited for approval.
- A JSONL run log is written for every run.
- **Done-check:** a yes/no "is the task complete?" question runs when the model says done, and when a move switches app. It correctly rejected false "done"s.

## Results, task "Open the Settings app"

| Model | Result | Steps | Time | App RAM (PSS) |
|---|---|---|---|---|
| Qwen3.5-0.8B | ✗ Kept saying "done" and never used open_app. Its one scroll opened the notification shade. | 5 | ~30 s | ~0.87 GB |
| LFM2.5-1.2B-Instruct | ✗ Run 1 used open_app Settings at step 2, then never stopped. Run 2 tapped Play Store and wandered there. | 25 (limit) | 110–150 s | ~1.3–1.4 GB |
| MiniCPM5-1B | ✓ open_app Settings, and the check confirmed it was complete | 1 | 12 s | ~1.23 GB |

MiniCPM5-1B, task "Turn on dark theme": ✗
- Step 1: it tapped "Share image" on the home-screen widget. Approval was asked, and I denied it.
- Step 2: it produced a garbage question (`'t"""…`), a greedy-decoding loop.
- Stopped with the Stop button.

## Speed
- Each step takes about 4–8 s (650–800 prompt tokens).
- Qwen3.5 and LFM2 are hybrid/recurrent models, so the prompt prefix can't be reused between steps (`reused=0`), and each step re-reads the whole prompt.
- MiniCPM5 (llama architecture) reuses part of the prompt.

## General problems seen (none are task-specific)
1. Small models stop too early (Qwen), or never stop (LFM).
2. **Loops:** the same tap again with no effect. Now blocked after 2 no-effect taps on the same element.
3. The home screen is noisy: widget elements (Gemini, Google search) take up the list.
4. Greedy decoding can loop on repeated characters (MiniCPM, step 2).
5. Free-text fields (ask_user, summary) are where junk appears.

## Next (benchmark and architecture steps)
- Run the 3-level benchmark on all three models.
- **Ideas, all general:**
  - a repetition penalty in the sampler
  - a cleaner screen description (merge duplicates, drop decorative widgets)
  - a sub-goal planner
  - limiting free text to fields that need it
