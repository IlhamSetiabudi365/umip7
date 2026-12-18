# Local model test, 18 December 2026

**The agent works offline on the emulator for simple tasks: 20 of 20 runs passed. On nine other tasks it passed 5 of 9.** It is ready for an alarm and timer demo. It is not yet a general phone assistant.

## Setup

| Item | Value |
| --- | --- |
| Model | Qwen3.5-0.8B, Q4_K_M, 533 MB, Apache-2.0 |
| Runs on | llama.cpp b13435 inside the Android 17 emulator, processor only |
| Emulator | 4 GB RAM, 6 cores, x86_64 |
| Computer | Intel Core Ultra 7 255H |
| RAM used by the model | 0.83 GB, with about 2 GB still free in Android |
| Internet | Emulator in airplane mode. A ping to the internet failed before the runs started |

A run passes only if Android itself shows the right result, for example the alarm in the system alarm list. The model's own report is not used.

## Main tasks, 5 runs each

| Task | Passed | Target | Median time |
| --- | --- | --- | --- |
| Set an alarm for 8 AM | 5/5 | 5/5 | 8.9 s |
| Start a 5 minute timer | 5/5 | 4/5 | 26.2 s |
| Open Settings | 5/5 | 4/5 | 17.9 s |
| Turn on dark mode | 5/5 | 3/5 | 28.1 s |

These tasks were also used to tune the agent, and the model gives almost the same answer each time. So this shows that the demo is stable, not that the agent is accurate in general.

## Other tasks, 1 run each

| Task | Result | What happened |
| --- | --- | --- |
| Wake me up at 6:45 in the morning | Pass | |
| Pasang alarm jam 9 malam | Pass | Malay and Indonesian wording |
| Set a timer for 10 minutes | Pass | |
| Open the Calendar app | Pass | |
| Set an alarm for 7 AM and turn on dark mode | Pass | Failed at first. Fixed, then passed |
| Turn off Bluetooth | Fail | Opened the right menu, then asked a question |
| Turn on auto-rotate screen | Fail | Kept scrolling and never opened the Display menu |
| Turn on battery percentage | Fail | Found the setting, then tapped it again and again |
| Add a contact named Rina | Fail | Asked a question instead of starting |

## Voice

Whisper Base wrote down 10 of 10 English commands correctly, in 1 to 2 seconds each. The voice was a Windows computer voice, not a person. One full run also passed through the control window: voice, text, plan, confirmation, alarm. Real voices, Malay, Indonesian and noisy rooms are not tested.

## Other options tried

| Option | Result |
| --- | --- |
| Qwen3.5-2B (1.28 GB) | Fits in 4 GB (1.85 GB used), but passed 3 of 4 main tasks in one run each. It failed dark mode |
| llama.cpp for Android arm64 | Starts in the emulator, but a small speed test did not finish in 8 minutes. The x86_64 version is used instead |

## Not done yet

- No test on a real phone. Emulator speed does not show phone speed.
- The agent loop and the speech recognition still run on the computer. Only the AI model runs inside Android.
- No real user has tried it.

## Repeat the test

```powershell
npm run local:bench -- 5 --offline
npm run local:bench -- 1 --extra --offline
```
