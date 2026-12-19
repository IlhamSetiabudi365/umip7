"""PDF 3: detailed account of what we did from last night to now, and what is left."""
from common import page, write_and_print

CSS = """
td.t { white-space: nowrap; color: #333; font-weight: 600; width: 92px; }
td.k { width: 82px; }
.kind { font-size: 8.5pt; padding: 1px 6px; border-radius: 9px; white-space: nowrap; }
.app { background: #e8f1fc; color: #174a85; }
.har { background: #fff3dc; color: #7a4f00; }
.env { background: #f1f1f1; color: #444; }
.pri { display: inline-block; min-width: 22px; text-align: center; font-weight: 700; color: #fff; background: #257de0;
       border-radius: 5px; padding: 0 5px; margin-right: 6px; font-size: 9pt; }
"""

BODY = """
<h1>UMIP7: what we did from last night to now</h1>
<div class="sub">From 18 December 2026, about 21:00, to 19 December 2026, about 16:00. Branch <code>feat/on-device-app</code>,
15 commits, nothing pushed yet.</div>

<div class="callout ok"><b>In one paragraph:</b> we rebuilt UMIP7 from scratch as an Android app that runs the AI model
<b>inside the phone, fully offline</b>, and operates other apps through Accessibility with no hard-coded tasks. We benchmarked
three small models in four rounds. The first overnight round looked like a total failure (1 of 125), but reading the run logs
showed that much of it was <b>our own bugs</b>: two prompt-format bugs in the app and three grading bugs in the test runner. After
fixing them and improving the agent's design, simple "open an app" tasks pass, but multi-step tasks (dark theme, alarm, contact)
do not yet. The two remaining causes are clear: the agent <b>says "done" too early</b>, or it <b>loops inside the right app</b>.</div>

<h2>Timeline</h2>
<table>
<tr><th>When</th><th>What happened</th><th>Result</th></tr>
<tr><td class="t">18 Dec 21:00</td><td><b>New direction agreed.</b> The whole agent runs on the phone (the emulator for now), offline, with a small
model (0.5 to 1.5 billion parameters), built from scratch, and <b>no hard-coded tasks</b>. Design doc written
(<code>knowledge/design/on-device-agent.md</code>) and a model-usage guide for Claude.</td><td>Plan approved</td></tr>
<tr><td class="t">18 Dec 21:30</td><td><b>Toolchain</b> set up inside the project: JDK 17, Android SDK through Google's new Android CLI (the old
<code>sdkmanager</code> is deprecated), NDK 28, CMake, Gradle 9.9.4, llama.cpp b13435. All downloads checksum-verified.</td><td>Builds on Linux</td></tr>
<tr><td class="t">18 Dec 21:45</td><td><b>The Android app</b>: Accessibility service (eyes and hands), overlay with Stop, approval prompts and a pointer,
llama.cpp compiled in through JNI, a grammar that only allows real elements and apps, run logs, unit tests. No INTERNET
permission.</td><td>App runs a task end to end</td></tr>
<tr><td class="t">18 Dec 22:54</td><td>Added a <b>done-check</b> and a first <b>loop guard</b>. Downloaded the 3 candidate models (Qwen3.5-0.8B, LFM2.5-1.2B,
MiniCPM5-1B, about 0.5 to 0.7 GB each, checksums verified). First smoke tests: MiniCPM opened Settings in 1 step.</td><td>Ready to benchmark</td></tr>
<tr><td class="t">19 Dec 00:00 to 05:08</td><td><b>Benchmark round 1</b> (overnight): 15 tasks in 3 levels, 3 models, 3 runs each. The emulator crashed at 05:08 after
125 of 135 runs.</td><td class="fail">1 of 125 passed</td></tr>
<tr><td class="t">08:45 to 09:53</td><td>Restarting the emulator loaded an old quick-boot snapshot (8 December), which <b>reverted the phone's storage</b>: the app,
the models and the round 1 run logs on the phone were lost (the results table on the PC was safe). Reinstalled everything and
reproduced the failures step by step.</td><td>Root causes found</td></tr>
<tr><td class="t">09:53 to 10:31</td><td><b>Bugs found in the app</b>: MiniCPM ran without its start token (it was half-broken all night); thinking models
were missing their empty think block; a cut-off plan crashed runs. <b>Design fixes</b>: loop guard for every kind of move,
"done" only after progress, plain-word questions, light repetition penalty. Built a <b>PC replay tool</b> (llama.cpp on the PC)
to test prompts in seconds instead of minutes.</td><td>Committed</td></tr>
<tr><td class="t">10:31 to 10:57</td><td>Done-check style chosen <b>per model</b>, measured on tasks that are not in the benchmark. Step limit 25 to 15.
<b>Two grading bugs</b> found in the test runner: "Open the Settings app" could never pass (Settings' task is called
<code>com.android.settings.root</code>), and the alarm check would accept PM for AM.</td><td>Committed</td></tr>
<tr><td class="t">10:58 to 11:19</td><td><b>Benchmark round 2</b>: 3 tasks (one per level), 3 models, 1 run.</td><td>1 of 9 passed</td></tr>
<tr><td class="t">11:20 to 12:47</td><td><b>The plan now picks the app</b> and the run starts there (measured first on 15 non-benchmark tasks: Qwen picked right
14 of 15). The automatic done-check only fires in the plan's app. <b>Third grading bug</b>: a running stopwatch makes Android's screen
dump fail and the old check read a stale file; the check now reads Clock's notification. Hidden-set sanity check.</td><td>Committed</td></tr>
<tr><td class="t">12:48 to 13:20</td><td><b>Benchmark round 3</b>: 5 tasks, 3 models, 1 run. Added a <b>watchdog</b> that stops on emulator loss, stalls or
harness errors.</td><td class="pass">4 of 15 passed</td></tr>
<tr><td class="t">13:20 to 14:09</td><td>Removed the done-check that ran right after the plan opened the app (it confirmed "Settings is open", not "dark theme
is on").</td><td>Committed</td></tr>
<tr><td class="t">14:37 to 15:35</td><td><b>Benchmark round 4</b>, same 5 tasks. The emulator's Android system crashed mid-round; the <b>watchdog caught it</b>.
Rebooted, added an automatic accessibility-service restart before every run, and redid only the spoiled run.</td><td class="pass">3 of 15 passed</td></tr>
<tr><td class="t">15:35 to now</td><td>Results written up (<code>knowledge/study/agent/model-benchmark.md</code>), these documents.</td><td></td></tr>
</table>

<h2>What exists now</h2>
<div class="grid2">
<div class="box"><b>On the phone</b>
<ul>
<li>The UMIP7 app: task box, plan, confirm, run, Stop, rating</li>
<li>Accessibility service: reads any screen, taps, types, scrolls</li>
<li>Overlay: status, STOP, Allow/Deny, pointer</li>
<li>llama.cpp inside the app; 3 model files</li>
<li>Run log per run, with the exact prompt of every step</li>
</ul></div>
<div class="box"><b>On the PC</b>
<ul>
<li>Toolchain and build scripts (<code>scripts/android/</code>)</li>
<li>Benchmark runner with resets and real-state pass checks</li>
<li>Watchdog for long runs</li>
<li>PC replay tool for fast prompt tests</li>
<li>Results: 4 CSV files and the write-up</li>
</ul></div>
</div>

<h2>Problems we hit and how we fixed them</h2>
<table>
<tr><th>Problem</th><th class="k">Kind</th><th>Effect</th><th>Fix</th></tr>
<tr><td>MiniCPM's chat template needs a start token (BOS) that llama.cpp did not add</td><td><span class="kind app">app</span></td>
<td>MiniCPM ran half-broken in round 1 (empty or junk answers)</td><td>Add BOS when the template asks for it</td></tr>
<tr><td>Thinking models (Qwen, MiniCPM) missing the empty think block</td><td><span class="kind app">app</span></td>
<td>Prompts did not match what the models were trained on</td><td>Add the block exactly as the template does</td></tr>
<tr><td>Loop guard only covered taps</td><td><span class="kind app">app</span></td><td>Scrolled 24 times in a row, repeated a denied tap 10 times</td>
<td>Every move that changes nothing or is denied is blocked until the screen changes</td></tr>
<tr><td>Free-text questions turned into junk (<code>'n'q'n'q...</code>)</td><td><span class="kind app">app</span></td><td>Wasted steps</td>
<td>Plain-word grammar, one unanswered question at most, light repetition penalty</td></tr>
<tr><td>Yes/no "is it done?" close to a coin flip</td><td><span class="kind app">app</span></td><td>False finishes and false "no"s</td>
<td>Reason first (MiniCPM thinks, others write Goal / Now / Answer), chosen per model on non-benchmark cases</td></tr>
<tr><td>Agent rarely started in the right app</td><td><span class="kind app">app</span></td><td>Scrolled the home screen or the notification shade</td>
<td>The plan picks the app and the run opens it first</td></tr>
<tr><td>"Open the Settings app" check never matched</td><td><span class="kind har">harness</span></td><td>That task could never pass in round 1</td>
<td>Match the task name by prefix</td></tr>
<tr><td>Alarm check ignored AM/PM</td><td><span class="kind har">harness</span></td><td>Could pass a wrong alarm</td><td>Require AM or PM</td></tr>
<tr><td>Stopwatch check read a stale screen dump</td><td><span class="kind har">harness</span></td><td>Could fail a run that really passed</td>
<td>Read Clock's stopwatch notification instead</td></tr>
<tr><td>Emulator quick-boot snapshot reverted storage</td><td><span class="kind env">emulator</span></td><td>App, models and phone-side run logs lost</td>
<td>Always cold-boot; copy every run log to the PC right after the run</td></tr>
<tr><td>Emulator crashes (05:08, and Android system crash in round 4)</td><td><span class="kind env">emulator</span></td><td>Lost or spoiled runs</td>
<td>Watchdog stops and alerts; runner restarts the accessibility service before every run; spoiled runs are redone</td></tr>
</table>

<h2>Where we stand against the project brief</h2>
<table>
<tr><th>Goal</th><th>Status</th></tr>
<tr><td>Deploy the model locally on a mobile phone</td><td class="pass">Done on the emulator. Not yet tried on a real phone.</td></tr>
<tr><td>Offline edge agentic automation</td><td>Working end to end, but only reliable on very simple tasks.</td></tr>
<tr><td>Fully tested prototype</td><td class="fail">Test setup is ready and trustworthy; the agent does not pass it yet.</td></tr>
<tr><td>Real-user use case, pitch deck and demo video</td><td class="fail">Not started: needs an agent that works reliably first.</td></tr>
</table>

<h2>What we have to do</h2>
<h3>Next: make the agent reliable (no fine-tuning)</h3>
<p><span class="pri">1</span><b>Make "done" honest.</b> Remove the rule that accepts the model's "done" after 2 rejections, and require two checks to
agree. This turns false successes into honest "not finished", which matters most for users. About 30 minutes, plus a re-run.</p>
<p><span class="pri">2</span><b>Sub-goal plans.</b> The plan already contains the route (for example "Open Settings, go to Sound, turn off touch
sounds"). Keep it as sub-goals, show the current one at every step, and move on when it is reached. This targets the loops
inside the right app. About 1 to 1.5 hours, tested on the PC with non-benchmark tasks first.</p>
<p><span class="pri">3</span><b>Close the typing loop.</b> Typing new text into the same field again and again is not caught by the loop guard today.</p>
<p><span class="pri">4</span><b>Safety gap.</b> During one run the agent tapped "Turn off airplane mode" without asking. Settings changes should
need approval; the current risky-word list does not catch that button.</p>

<h3>Then: prove it</h3>
<p><span class="pri">5</span><b>Bigger benchmark</b> once the score moves: more tasks per level and the hidden set, with the watchdog.</p>
<p><span class="pri">6</span><b>Real phone</b> (arm64): faster than the emulator and closer to real use. The app already builds for arm64.</p>
<p><span class="pri">7</span><b>Pick the real-user use case</b> and the demo tasks, based on what passes reliably.</p>
<p><span class="pri">8</span><b>Demo video and investor pitch deck</b> with a working demo on the phone.</p>

<h3>Later (roadmap)</h3>
<p><span class="pri">9</span><b>Fine-tune our own model</b> on the run logs (every step's exact prompt is already saved). Not now: we first improve
the architecture and benchmark without fine-tuning.</p>
<p><span class="pri">10</span><b>Housekeeping:</b> push the branch and open a pull request (nothing is pushed yet).</p>

<div class="foot">Sources: git history of <code>feat/on-device-app</code>, <code>knowledge/study/agent/benchmark-*.csv</code>,
<code>knowledge/study/agent/model-benchmark.md</code>. All times are local (WITA) on 18 and 19 December 2026.</div>
"""

if __name__ == "__main__":
    write_and_print("3-UMIP7-progress-report", page("UMIP7 progress report", BODY, CSS))
