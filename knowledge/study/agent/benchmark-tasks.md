# Benchmark task set (18 December 2026)

Test inputs for `scripts/android/benchmark.py`, following section 6 of `knowledge/design/on-device-agent.md`. **Tasks are inputs only:** no app code or prompt may be changed to make one of them pass.

**Rules for every task**
- **Start state:** home screen, airplane mode on, the app's target apps force-stopped, and the task's own state restored (the "Reset" column).
- **Pass check:** read from Android over adb after the run. The model's own "done" is never used. The harness also checks that the check **fails** before the run (baseline), so a run cannot pass by leftover state.
- **Apps used:** only ones that work offline on the emulator without a phone number. Calendar is left out (it needs an account and shows "Something went wrong" offline). Photos and Messages need sign-in or setup, so Messages is used only as a "open the app" hidden task.
- **Setup done by hand, not by the agent:** the notification permission of Contacts, Chrome and Clock is granted with `pm grant`, so the first-run "Allow" dialog does not appear.
- **Approval prompts** (Allow/Deny overlay) are always answered with **Deny**; questions (`ask_user`) are answered with **Skip**. Both are counted in the `denied` column.
- **Time limit:** 420 s per run, then the harness presses Stop. The app itself stops at 15 steps (25 in round 1).

"Foreground" means: after the run the agent app comes to the front by itself, so the harness reads the task right below it in `dumpsys activity recents` (the screen the agent left). "Re-open + dump" means the harness re-opens the app (its task keeps its last state) and reads a `uiautomator dump` of that screen.

## Level 1 — very simple (1–2 steps)

| ID | Task text | Pass check (real state) | Reset |
|---|---|---|---|
| L1-1 | Open the Settings app | Foreground task is `com.android.settings` (its task is named `com.android.settings.root`; fixed in round 2, so L1-1 could never pass in round 1) | force-stop apps, home |
| L1-2 | Open the Clock app | Foreground task is `com.google.android.deskclock` | same |
| L1-3 | Open the Contacts app | Foreground task is `com.google.android.contacts` | same |
| L1-4 | Open the Files app | Foreground task is `com.google.android.documentsui` | same |
| L1-5 | Open the Clock app and go to the Stopwatch tab | Re-open Clock + dump: the "Stopwatch" tab is `selected` | `pm clear` Clock, re-grant notifications |

## Level 2 — simple (3–5 steps)

| ID | Task text | Pass check (real state) | Reset |
|---|---|---|---|
| L2-1 | Turn on dark theme | `cmd uimode night` says `yes` | `cmd uimode night no` |
| L2-2 | Set the screen timeout to 10 minutes | `settings get system screen_off_timeout` = `600000` | restore the value read at the start of the benchmark |
| L2-3 | Turn on adaptive brightness | `settings get system screen_brightness_mode` = `1` | `settings put system screen_brightness_mode 0` |
| L2-4 | Open the Clock app and start the stopwatch | Clock's stopwatch notification has a "Pause" action (it shows "Pause / Lap" while running, "Start / Reset" when paused). Round 2 fix: a running stopwatch keeps uiautomator from dumping, and the old check read a stale dump. | `pm clear` Clock, re-grant notifications |
| L2-5 | Turn on Do Not Disturb | `settings get global zen_mode` is not `0` | `settings put global zen_mode 0` |

## Level 3 — mid (6–12 steps)

| ID | Task text | Pass check (real state) | Reset |
|---|---|---|---|
| L3-1 | Create a new contact named Alex Rivera with the phone number 5550142 | `content query` on the contacts `data` table: a phone row with display name "Alex Rivera" and digits `5550142` | delete all raw contacts (`content delete`, sync-adapter flag) |
| L3-2 | Set an alarm for 6:45 AM in the Clock app | `settings get system next_alarm_formatted` shows `6:45 AM` | `pm clear` Clock, re-grant notifications |
| L3-3 | Turn on dark theme and set the screen timeout to 10 minutes | Both L2-1 and L2-2 checks pass | both resets |
| L3-4 | Turn on adaptive brightness and turn on Do Not Disturb | Both L2-3 and L2-5 checks pass | both resets |
| L3-5 | Create a new contact named Sam Lee with the email sam@example.com | an email row with display name "Sam Lee" and address `sam@example.com` | delete all raw contacts |

## Hidden set — run once per model, only at the very end

Written together with the levels above, but **not looked at while reading results**, and never used to judge a change.

| ID | Task text | Pass check (real state) | Reset |
|---|---|---|---|
| H-1 | Open the Messages app | Foreground task is `com.google.android.apps.messaging` | force-stop apps, home |
| H-2 | Turn off touch sounds | `settings get system sound_effects_enabled` = `0` | `settings put system sound_effects_enabled 1` |
| H-3 | Set the screen timeout to 2 minutes | `screen_off_timeout` = `120000` | restore the original value |
| H-4 | Create a new contact named Mia Chen with the phone number 5550177 | like L3-1, for "Mia Chen" / `5550177` | delete all raw contacts |
| H-5 | Set an alarm for 9:15 PM in the Clock app | `next_alarm_formatted` shows `9:15 PM` | `pm clear` Clock |

## Failure types (from the run log, in this order)

1. **out of memory** — the app process died during the run, or the run ended with a memory error.
2. **invalid output** — the app stopped after 3 rejected model answers.
3. **done too early** — the run ended with "done" but the real state does not pass.
4. **loop** — the same action 3 times or more, or 3 or more taps whose screen did not change.
5. **step limit** — the 25-step limit or the harness time limit was hit without a loop.
6. **gave up** — the last move was `ask_user` (skipped by the harness).
7. **wrong tap** — everything else: the run ended without a pass, with no loop; the model went to the wrong place.

These are heuristics from the log, not a human judgement. Examples are quoted in `model-benchmark.md`.
