# Model benchmark, round 1, and what it uncovered (19 December 2026)

The task set and pass checks are in `benchmark-tasks.md`, the runner is `scripts/android/benchmark.py`, and the raw rows are in `benchmark-results.csv`. The method is section 6 of `knowledge/design/on-device-agent.md`.

## Round 1 results (stopped at 125 of 135 main runs)

The emulator crashed at 05:08, so the last 10 MiniCPM runs (5 at level 2, 5 at level 3) and the hidden set were never run.

| Model | Level 1 | Level 2 | Level 3 | App RAM (PSS) | s / step |
|---|---|---|---|---|---|
| Qwen3.5-0.8B | 0/15 | 0/15 | 0/15 | ~0.9 GB | ~5–10 |
| LFM2.5-1.2B-Instruct | 1/15 | 0/15 | 0/15 | ~1.3 GB | ~6–7 |
| MiniCPM5-1B | 0/15 | 0/10 | 0/10 | ~1.2 GB | ~6–11 |

**Failure types**
- **Qwen:** "done too early". It said done at step 1 of every level 1 run.
- **LFM:** "loop". It used all 25 steps in nearly every run. Its one pass (L1-5) also used all 25 steps, so it landed on the Stopwatch tab by chance.
- **MiniCPM:** "loop", plus a "plan error" in 3 runs and nonsense free text.

**Round 1 does not measure the models fairly.** Looking into the run logs turned up bugs in the app itself (below). The MiniCPM column is the most affected.

## Bugs found by reading the run logs

1. **MiniCPM ran without its BOS token.** Its chat template starts with `{{- bos_token }}`, but its GGUF sets `add_bos_token = false`, and llama.cpp's built-in template code (`llama_chat_apply_template`) does not add it.
   - Without `<s>`, MiniCPM5-1B answers a plain question ("Name three fruits…") with an empty reply.
   - With `<s>`, it answers normally.
   - **Fix (general):** when the template uses `bos_token` and the vocab does not add BOS, the app adds it.
2. **Thinking models had no empty think block.** Qwen3.5's and MiniCPM5's templates add `<think>\n\n</think>\n\n` after the assistant header when thinking is off. The app left it out, so their prompts didn't match what the models were trained on.
   - **Fix (general):** add the same block whenever the template contains it.
3. **A cut-off plan crashed the run** (MiniCPM L1-2, 3 runs). A plan that hit the token limit had no closing `}`, so parsing failed before the run started.
   - **Fix:** fall back to the task text as the plan.

## Agent design changes (general, never task-specific)

- **Loop guard for every move.** Any move that leaves the screen unchanged, or that the user denies, is removed from the next step's grammar until the screen changes. That covers tap, long press, scroll per direction, back, home, wait and open app.
  - Before, only taps were blocked, and only after 2 failures. MiniCPM then scrolled up 24 times in a row, and repeated one denied tap 10 times.
- **Open app is never offered for the app already on screen.**
- **"done" is offered only after a move has changed the screen,** so the agent can't "finish" before doing anything (Qwen's step-1 done).
- **ask_user is blocked after one unanswered question.**
- **Questions, summaries and plans must be plain words:** each word starts with a letter or digit, separated by single spaces. This rules out junk like `'n'q'n'q…`.
- **Light repetition penalty** (1.1 over the last 64 generated tokens). It only reorders what the grammar allows.
- **The done-check thinks first** on thinking models (`<think>` left open, ending in `</think> yes|no`).
  - Replayed on the PC, MiniCPM5 answered "no" for "Settings is open" (should be yes) and "yes" for a Google error page (should be no).
  - With thinking, it got both right, at about 100 extra tokens.
  - Qwen3.5-0.8B still answered "yes" to both, even with thinking.
- **Full prompt, grammar and check answer in the run log,** so any step can be replayed off the phone. These are also the inputs for fine-tuning.

## Replaying steps on the PC

A host build of llama.cpp (`tools/llama-host`, git-ignored) runs the same GGUF files on the PC:

```bash
cmake -S tools/llama-src -B tools/llama-host -G Ninja -DCMAKE_BUILD_TYPE=Release -DLLAMA_CURL=OFF
cmake --build tools/llama-host --target llama-completion -j 20
```

A logged prompt, wrapped in the model's chat format, gives the same answer on the PC as on the phone (greedy decoding). It takes seconds instead of minutes, which makes it the fastest way to test a prompt or format change before a phone run.

## Small re-test after the fixes (MiniCPM5-1B, one run each, not the full benchmark)

A full re-run takes hours, so only a small sample was run. It includes 2 hidden-set tasks, as the rules require for any change.

| Task | Round 1 | After fixes, 450-token thinking check | After fixes, 180-token thinking check |
|---|---|---|---|
| L1-1 Open the Settings app | ✗ | ✗ loop | ✗ loop |
| L1-3 Open the Contacts app | ✗ | ✓ (opened the app, then the check took too long) | ✓ by state, but it looped after opening the app |
| L2-1 Turn on dark theme | ✗ | ✗ (harness time limit) | ✗ loop |
| H-1 Open the Messages app (hidden) | not run | ✓ **1 step, 15 s, finished cleanly** | ✓ **1 step, 15 s, finished cleanly** |
| H-2 Turn off touch sounds (hidden) | not run | ✗ (harness time limit) | ✗ (harness time limit) |

**Findings**
- **No more junk text,** and blocked moves stop the long repeats. MiniCPM now often opens the right app at step 1, which it never did in round 1.
- **The thinking check is right when it gets to finish, but it's slow on the emulator** (~9 tokens/s, so a 450-token budget is up to 50 s per check).
- **At 180 tokens it is often cut off** while copying the screen list into its reasoning, and then answers "no". That's why "Open Contacts" didn't stop after step 1.
- **Knowing when to stop is the main weakness.** So is choosing where to go on level 2 tasks: it scrolls the home screen or the notification shade instead of opening Settings.

## Next steps (proposed)

1. **Fine-tune MiniCPM5-1B** (or the best model after this round) on good runs. These would be our own correct demonstrations of general moves on many tasks, never the benchmark tasks. The run log now records the exact prompt for every step, which is the training input.
2. **Cheaper done-check:** ask the thinking check for a one-line reason ("Goal: … / Screen: …") instead of free thinking, so it fits a small budget.
3. **Re-run the full benchmark** only after (1), and with the emulator cold-booted.

## Lessons

- **Read the run logs before trusting a score.** Two of the three models were partly broken by the prompt format.
- **A yes/no answer straight away is close to a coin flip for 1B models.** Letting a thinking model reason first fixed it for MiniCPM5.
- **Emulator quick-boot can wipe results.** Starting the AVD normally loaded an 8 December quick-boot snapshot, which reverted the phone's storage, and with it the installed app, the models and all round 1 run logs on the phone. Start it with `-no-snapshot-load`, and pull the run logs off the phone after each benchmark.
- **The agent tapped "Turn off airplane mode" without asking.** Settings changes are on the approval list in CLAUDE.md, but the risky-word policy doesn't catch that button. This is still open.

## Round 2: 3 tasks × 3 models × 1 run (19 December 2026, 10:58–11:21)

**Setup**
- **Agent:** commit `eb7ea95`, with all the fixes above, a 15-step limit and the per-model done-check (MiniCPM5 thinks first, the others answer Goal / Now / Answer).
- **Harness:** commit `086ec89`.
- **Before the run:** the 3 pass checks were proven on the phone, each failing before and passing with the result set by hand. Every failure below was checked in its step log; all are model mistakes.
- **No fine-tuning.** Raw rows are in `benchmark-round2.csv`.

| Model | L1-1 Open the Settings app | L2-1 Turn on dark theme | L3-2 Alarm for 6:45 AM | App RAM | s / step |
|---|---|---|---|---|---|
| Qwen3.5-0.8B | ✓ **1 step, 16 s** | ✗ done too early (1 step) | ✗ done too early (6 steps) | ~0.93 GB | 14–18 |
| LFM2.5-1.2B-Instruct | ✗ done too early (7 steps) | ✗ done too early (2 steps) | ✗ loop (15 steps) | ~1.37 GB | 6–11 |
| MiniCPM5-1B | ✗ loop (15 steps) | ✗ loop (15 steps) | ✗ loop (15 steps) | ~1.22 GB | 8–14 |

**What happened**
- **Qwen, L1-1:** open_app Settings, then the check said yes. A clean pass.
- **Qwen, L2-1 and L3-2:** it pulled down the notification shade or opened Clock, then the Goal/Now check said "yes" on the wrong screen.
- **LFM, L1-1:** it opened Settings at step 2, but the check said "no" there. It then wandered into Files, and the check said "yes".
- **LFM, L2-1:** it opened an unrelated app, and the check said "yes, dark theme applied".
- **MiniCPM:** it opened Settings at step 1 of L1-1, but its thinking check said "no" every time. On L2-1 and L3-2 it never found the right app; it long-pressed in the notification shade, or tapped around the Google app.

**Reading it**
- **Only 1 of 9 passed.** Round 2 can't separate the models statistically; each task ran once.
- **The done-check decides most outcomes.** After an app switch, a wrong "yes" ends the run on the wrong screen (Qwen, LFM). A wrong "no" sends a model away from a finished task (LFM and MiniCPM on L1-1).
- **Choosing the route for level 2 and 3** (open Settings / Clock first) is weak in all 3 models: they use scroll, the shade, or the Google app instead of open_app.
- **Speed:** Qwen is the slowest per step on the emulator even though it's the smallest. Its prompts are never reused (hybrid model, full re-read every step).

## Round 3: 5 tasks × 3 models × 1 run (19 December 2026, 12:48–13:19)

**What changed since round 2**
- **The plan now also picks the app** the task is done in (or none), and the run opens it first.
- **The automatic done-check after an app switch only runs for the plan's app.**
- **App choice** was measured first on 15 tasks outside the benchmark: Qwen 14/15, LFM 7/15, MiniCPM 5/15 (plan-then-app format).
- **Harness:**
  - L2-4 reads the stopwatch from Clock's notification.
  - Screen dumps no longer fall back to a stale file. A running stopwatch makes uiautomator fail, and the old L2-4 check read the previous dump.
  - Both new pass checks were proven on the phone before the run.
- **A watchdog** (`scripts/android/watch-benchmark.sh`) ran alongside and found no problems.
- **Code:** agent commit `b64b479`, greedy decoding, no fine-tuning. Raw rows are in `benchmark-round3.csv`.

| Model | L1-1 Settings | L2-1 Dark theme | L2-4 Stopwatch | L3-1 Contact | L3-2 Alarm 6:45 AM | Passed |
|---|---|---|---|---|---|---|
| Qwen3.5-0.8B | ✓ 8 steps | ✗ done too early | ✗ done too early | ✗ loop | ✗ done too early | 1/5 |
| LFM2.5-1.2B-Instruct | ✓* 15 steps | ✗ done too early | ✓* 15 steps | ✗ loop | ✗ loop | 2/5 |
| MiniCPM5-1B | ✓ 15 steps, 271 s | ✗ loop | ✗ loop | ✗ loop | ✗ loop | 1/5 |

✓* = passed by end state only: the agent never decided it was done.
- **LFM, L1-1:** it opened Settings, then tapped around inside it until the step limit.
- **LFM, L2-4:** its taps inside Clock started the stopwatch along the way.

**Total: 4/15, with 2 clean passes.** On the same 3 tasks as round 2, it's now 3/9, up from 1/9.

**App the plan picked** (correct is Settings, Settings, Clock, Contacts, Clock)
- **Qwen:** 5/5 correct.
- **LFM:** 4/5 (none for dark theme).
- **MiniCPM:** 3/5 (none for Settings, Chrome for dark theme).

**What fails now**
1. **A false "yes" right after the plan opens the app.** Qwen L2-1 and L3-2 ended at step 1 ("Settings is open", "Clock is open"). The check confirms the app, not the task. This path was added in round 3 (the check after the plan's open_app). Removing it, and leaving "done" to the model with the check, is the obvious next change.
2. **Loops inside the right app** on level 2 and 3 tasks. The models reach Clock / Contacts / Settings, then tap the same few elements.
   - **Qwen, L3-1:** typed into the same field 7 times. A type with new text changes the screen, so the loop guard doesn't stop it.
3. **A false "no" on a finished task** (Qwen L1-1, and MiniCPM needed 13 checks) still costs steps, but it no longer loses the run. The model's own "done" is accepted after 2 rejections.

## Round 4: same 5 tasks, after removing the check right after the plan's open (19 December 2026)

**Setup**
- **Agent:** commit `4705430`. The done-check no longer runs right after the plan opens the app; the model decides "done", and the check confirms it.
- **Same 5 tasks, 1 run each,** greedy decoding, no fine-tuning. Raw rows are in `benchmark-round4.csv`.

| Model | L1-1 Settings | L2-1 Dark theme | L2-4 Stopwatch | L3-1 Contact | L3-2 Alarm | Passed |
|---|---|---|---|---|---|---|
| Qwen3.5-0.8B | ✓ 4 steps | ✗ done too early | ✗ done too early | ✗ done too early | ✗ done too early | 1/5 |
| LFM2.5-1.2B-Instruct | ✗ loop | ✗ done too early | ✓* 15 steps | ✗ loop | ✗ loop | 1/5 |
| MiniCPM5-1B | ✓ **1 step, 31 s** | ✗ loop | ✗ loop | ✗ loop | ✗ loop | 1/5 |

**Total: 3/15** (round 3: 4/15). ✓* = passed by end state only (the stopwatch was started by tapping around).

**What changed**
- **Qwen no longer ends at step 1.** It works 3–6 steps, then says "done" too early, and its check agrees. In 1 of the 4 cases (L3-1) the check said "no" twice, and the rule that accepts "done" after 2 rejections let it through anyway.
- **MiniCPM's Settings pass is now clean:** 1 step, 31 s (round 3: 15 steps, 271 s).
- **LFM's round 3 Settings pass is gone.** It was an end-state pass, so it was expected to be unstable.

**Process problem, caught by the watchdog**
- The emulator's Android system crashed ("DeadSystemException: The system died"). That left uiautomator and the agent's accessibility service half-dead, and MiniCPM's L3-2 run never started (0 steps).
- The watchdog stopped with a harness-error alert. The invalid row was removed, the phone was rebooted, and only that run was redone.
- **Runner change:** it now restarts the agent's accessibility service before every run (`ensure_service`), because the service can be listed as bound while the app has lost it.

**Next (agreed direction)**
1. **Make "done" honest:** drop the accept-after-2-rejections rule, and require two checks to agree.
2. **Sub-goal plans:** keep the plan's route (for example "Settings → Sound → touch sounds") as sub-goals, to cut the loops inside the right app.
