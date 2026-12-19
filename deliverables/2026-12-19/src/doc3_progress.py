"""PDF 3: what we have done so far, and what is left. Kept short on purpose."""
from common import page, write_and_print

CSS = """
body { font-size: 10.5pt; }
h2 { margin: 12px 0 5px; }
td, th { padding: 3px 6px; }
td.t { white-space: nowrap; font-weight: 600; width: 150px; }
td.r { white-space: nowrap; width: 90px; }
.pri { display: inline-block; width: 22px; text-align: center; font-weight: 700; color: #fff; background: #257de0;
       border-radius: 5px; margin-right: 8px; font-size: 9.5pt; }
.todo p { margin: 4px 0; }
"""

BODY = """
<h1>UMIP7: progress report</h1>
<div class="sub">Status as of 19 December 2026.</div>

<div class="callout ok">
<b>In short</b>
<ul>
<li>The app runs the AI <b>inside the phone, offline</b>, and uses other apps by itself.</li>
<li>We tested 3 small AI models in <b>4 benchmark rounds</b>.</li>
<li><b>Simple tasks work</b> (open an app). <b>Multi-step tasks don't yet.</b></li>
</ul>
</div>

<h2>What we did</h2>
<table>
<tr><th>Stage</th><th>What</th><th>Result</th></tr>
<tr><td class="t">Plan</td><td>On-phone, offline, small model, no hard-coded tasks</td><td class="r">Agreed</td></tr>
<tr><td class="t">Tools</td><td>Android build tools and the AI engine (llama.cpp)</td><td class="r">Ready</td></tr>
<tr><td class="t">App</td><td>Reads the screen, taps and types, Stop button, safety prompts</td><td class="r">Working</td></tr>
<tr><td class="t">Models</td><td>Qwen3.5-0.8B, LFM2.5-1.2B, MiniCPM5-1B</td><td class="r">Installed</td></tr>
<tr><td class="t">Benchmark round 1</td><td>15 tasks, 3 models, 3 runs each</td><td class="r fail">1 of 125</td></tr>
<tr><td class="t">Fixes</td><td>Found bugs in our app and in our test grading</td><td class="r">Fixed</td></tr>
<tr><td class="t">Benchmark round 2</td><td>3 tasks, after the fixes</td><td class="r">1 of 9</td></tr>
<tr><td class="t">Smarter plan</td><td>The plan picks the right app first</td><td class="r">Added</td></tr>
<tr><td class="t">Benchmark round 3</td><td>5 tasks</td><td class="r pass">4 of 15</td></tr>
<tr><td class="t">Better check</td><td>Removed a check that ended runs too early</td><td class="r">Done</td></tr>
<tr><td class="t">Benchmark round 4</td><td>Same 5 tasks</td><td class="r pass">3 of 15</td></tr>
</table>

<h2>Problems we fixed</h2>
<table>
<tr><th>Problem</th><th>Fix</th></tr>
<tr><td>One model was set up wrong (missing start token)</td><td>Fixed the prompt format</td></tr>
<tr><td>Test bugs: some tasks could never pass</td><td>Fixed and re-checked every test</td></tr>
<tr><td>Agent repeated the same move</td><td>Useless moves are now blocked</td></tr>
<tr><td>Agent started in the wrong app</td><td>The plan picks the app</td></tr>
<tr><td>Emulator crashed and lost logs</td><td>Watchdog, and logs saved to the PC</td></tr>
</table>

<h2>Where we stand</h2>
<table>
<tr><td>Model on the phone, offline</td><td class="pass">Done (emulator)</td></tr>
<tr><td>Agent does tasks by itself</td><td>Simple tasks only</td></tr>
<tr><td>Fully tested prototype</td><td class="fail">Not yet</td></tr>
<tr><td>Use case, pitch deck, demo video</td><td class="fail">Next</td></tr>
</table>

<h2>What's next</h2>
<div class="todo">
<p><span class="pri">1</span><b>Honest "done":</b> the agent only says done when it really is.</p>
<p><span class="pri">2</span><b>Step-by-step plans:</b> follow the route (Settings, Display, Dark theme) to stop loops.</p>
<p><span class="pri">3</span><b>Safety:</b> ask before any settings change.</p>
<p><span class="pri">4</span><b>Bigger benchmark</b>, then a <b>real phone</b>.</p>
<p><span class="pri">5</span><b>Demo video and pitch deck.</b></p>
<p class="muted small">Later: train our own model on the agent's logs.</p>
</div>
"""

if __name__ == "__main__":
    write_and_print("3-UMIP7-progress-report", page("UMIP7 progress report", BODY, CSS, margin="10mm 14mm"))
