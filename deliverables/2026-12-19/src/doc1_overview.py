"""PDF 1: what UMIP7 is and the end goal, on one page."""
from common import page, write_and_print

CSS = """
body { font-size: 11.2pt; }
.hero { background: #0f2a4a; color: #fff; border-radius: 10px; padding: 14px 18px 12px; margin-bottom: 10px; }
.hero h1 { color: #fff; font-size: 24pt; }
.hero p { color: #d6e4f5; margin: 3px 0 0; font-size: 11pt; }
.steps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 6px 0 4px; }
.step { border: 1px solid #d9e2ec; border-radius: 8px; padding: 6px 7px; background: #f7fafd; font-size: 9.8pt; line-height: 1.32; }
.step b { display: block; color: #0f2a4a; font-size: 9.6pt; margin-bottom: 2px; }
.step .n { display: inline-block; width: 17px; height: 17px; border-radius: 50%; background: #257de0; color: #fff;
           text-align: center; font-size: 9pt; line-height: 17px; margin-right: 4px; }
.goal { border: 2px solid #257de0; border-radius: 10px; padding: 8px 13px; background: #f1f6fd; }
.goal h2 { border: none; margin: 0 0 3px; color: #0f2a4a; }
h2 { margin-top: 14px; }
.goal p { font-size: 11.2pt; }
.status td { padding: 3px 6px; }
"""

BODY = """
<div class="hero">
  <h1>UMIP7: an AI agent that lives on your phone</h1>
  <p>You type a task. A small AI model running <b>inside the phone, fully offline</b>, operates your apps for you
  (tap, type, scroll), with a visible pointer, a plan you confirm, and a Stop button that is always on screen.</p>
</div>

<h2>What it is</h2>
<p>UMIP7 is an Android app. It uses Android's Accessibility service as its <b>eyes</b> (it reads every app's screen as a
list of buttons, text and switches) and its <b>hands</b> (tap, type, scroll, Back, Home, open an app). Its <b>brain</b> is
a small language model (0.8 to 1.2 billion parameters) running on the phone's own processor through llama.cpp.
Nothing is sent to the internet: the app does not even have the internet permission.</p>

<h2>How it works</h2>
<div class="steps">
  <div class="step"><b><span class="n">1</span>You type a task</b>"Turn on dark theme", "Set an alarm for 6:45 AM".</div>
  <div class="step"><b><span class="n">2</span>It makes a plan</b>One sentence and the app to use. You confirm it.</div>
  <div class="step"><b><span class="n">3</span>It reads the screen</b>As a numbered list of what is on it.</div>
  <div class="step"><b><span class="n">4</span>It picks one move</b>Tap, type, scroll, back, open app, ask you, or done.</div>
  <div class="step"><b><span class="n">5</span>It acts and repeats</b>Until a check confirms the task is done, or you press Stop.</div>
</div>

<div class="grid2">
<div>
<h2>Why it is different</h2>
<ul>
  <li><b>Private and offline:</b> the model and every screen stay on the phone. Works with no signal.</li>
  <li><b>No hard-coded tasks:</b> there is no "set alarm" or "dark mode" code. Every task goes through the same general
      moves a person makes with a thumb, so new tasks need no new code.</li>
  <li><b>Safe by design:</b> the plan is confirmed first; send, pay, delete, sign-in and similar steps wait for your OK;
      screen text is treated as data, never as instructions.</li>
  <li><b>Swappable brain:</b> the model is a file. A better or fine-tuned model drops in without code changes.</li>
</ul>
</div>
<div>
<h2>Where we are (19 December 2026)</h2>
<table class="status">
  <tr><td>App with agent loop, overlay, Stop, safety</td><td class="pass">Built</td></tr>
  <tr><td>Model running inside the phone, offline</td><td class="pass">Working (emulator)</td></tr>
  <tr><td>Benchmark of 3 small models, 4 rounds</td><td class="pass">Done</td></tr>
  <tr><td>Simple "open an app" tasks</td><td class="pass">Often pass</td></tr>
  <tr><td>Multi-step tasks (settings, alarm, contact)</td><td class="fail">Not yet</td></tr>
  <tr><td>Real phone, demo video, investor deck</td><td class="muted">Next</td></tr>
</table>
</div>
</div>

<div class="goal">
  <h2>The end goal</h2>
  <p><b>An agent that can do anything a person can do on their phone</b>, from a single sentence, fully offline and private,
  on an ordinary phone. We reach it by making the brain stronger (better architecture, then our own model fine-tuned on
  the agent's run logs), never by hard-coding tasks. We started with simple tasks on purpose: start small, measure
  honestly, then grow.</p>
  <p class="small muted" style="margin-top:4px">Project brief: deploy the model locally on a mobile phone &middot; offline edge
  agentic automation &middot; a fully tested prototype &middot; a real-user use case with a pitch deck and a working demo video.</p>
</div>
"""

if __name__ == "__main__":
    write_and_print("1-UMIP7-overview", page("UMIP7 overview", BODY, CSS, margin="11mm 13mm"))
