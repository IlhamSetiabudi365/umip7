# Handover to Ilham: local model on the emulator

Your phone agent can now run with a small open-source model **inside the emulator**, with no internet, no account and no API key. You can type the task or say it. Your cloud setup still works the same way.

## Try it

Follow **Run offline** in the [README](../../../README.md). Use PowerShell, not WSL: the model is reached through Windows, and WSL normally cannot see that address.

Good first tasks: "Set an alarm for 8 AM", "Start a 5 minute timer", "Turn on dark mode".

## What changed in your code

| File | Change |
| --- | --- |
| `src/model.js`, `src/model-config.js` | New `LLM_PROFILE=small`: short text prompt, no screenshot |
| `src/policy.js`, `src/device-adb.js` | New actions `set_alarm` and `set_timer`. Finds adb on Windows. Chooses "Wait" when Android says an app isn't responding |
| `src/http.js`, `public/` | Speak button and the voice endpoint |
| `src/hotkey.js`, `scripts/emu.js` | Also work from Windows, not only WSL |
| `package.json` | New `local:` commands. `npm test` no longer uses `--test-isolation=none`, because Node 22.20 rejects that option |

New code is in `src/local/`, `src/voice.js` and `scripts/local/`.

## Results and limits

See the [test results](../agent/local-model-test.md). In short: alarms, timers and opening apps work well. Finding settings deep in menus and filling in forms do not work well yet.

## Good next steps

1. Test on a real arm64 phone with at least 8 GB RAM.
2. Move the agent loop into the Android app (Phase 2 in your proposal).
3. Let one real person use it, and write the feedback in `knowledge/feedback/`.
