"""PDF 1: what UMIP7 is and the end goal, on one page. Kept short on purpose."""
from common import page, write_and_print

CSS = """
body { font-size: 12pt; }
.hero { background: #0f2a4a; color: #fff; border-radius: 12px; padding: 22px 24px; margin-bottom: 18px; }
.hero h1 { color: #fff; font-size: 27pt; margin: 0 0 6px; }
.hero p { color: #d6e4f5; margin: 0; font-size: 14pt; }
h2 { font-size: 15pt; margin: 20px 0 8px; }
.steps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.step { border: 1px solid #d9e2ec; border-radius: 10px; padding: 12px 10px; background: #f7fafd; text-align: center; }
.step .n { display: block; width: 26px; height: 26px; margin: 0 auto 6px; border-radius: 50%; background: #257de0; color: #fff;
           font-weight: 700; line-height: 26px; }
.step b { display: block; font-size: 12pt; color: #0f2a4a; }
.step span { font-size: 10pt; color: #555; }
.points { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.point { border-left: 4px solid #257de0; background: #f5f8fc; padding: 10px 12px; border-radius: 0 8px 8px 0; }
.point b { display: block; font-size: 12.5pt; }
.point span { color: #555; font-size: 10.5pt; }
.status td { padding: 6px 8px; font-size: 11pt; }
.goal { margin-top: 20px; border: 2px solid #257de0; border-radius: 12px; padding: 16px 20px; background: #f1f6fd; }
.goal b { font-size: 15pt; color: #0f2a4a; }
.goal p { margin: 6px 0 0; font-size: 12pt; color: #333; }
"""

BODY = """
<div class="hero">
  <h1>UMIP7</h1>
  <p>An AI agent that lives on your phone. You type a task, and it uses your apps for you: fully offline.</p>
</div>

<h2>How it works</h2>
<div class="steps">
  <div class="step"><span class="n">1</span><b>Type a task</b><span>"Turn on dark theme"</span></div>
  <div class="step"><span class="n">2</span><b>Plan</b><span>You confirm it</span></div>
  <div class="step"><span class="n">3</span><b>Read the screen</b><span>Buttons and text</span></div>
  <div class="step"><span class="n">4</span><b>Tap or type</b><span>One move at a time</span></div>
  <div class="step"><span class="n">5</span><b>Check</b><span>Repeat until done</span></div>
</div>

<h2>Why it's different</h2>
<div class="points">
  <div class="point"><b>Private and offline</b><span>The AI runs inside the phone. No internet needed.</span></div>
  <div class="point"><b>No shortcuts</b><span>No hard-coded tasks. It really uses the apps.</span></div>
  <div class="point"><b>Safe</b><span>You confirm the plan. Stop button always on screen.</span></div>
  <div class="point"><b>Upgradable</b><span>The AI model is one file. Swap in a better one.</span></div>
</div>

<h2>Where we are (19 December 2026)</h2>
<table class="status">
  <tr><td>App and agent on the phone, offline</td><td class="pass">Done (emulator)</td></tr>
  <tr><td>Simple tasks ("open an app")</td><td class="pass">Working</td></tr>
  <tr><td>Multi-step tasks (settings, alarm, contact)</td><td class="fail">Not yet</td></tr>
  <tr><td>Real phone, demo video, pitch deck</td><td class="muted">Next</td></tr>
</table>

<div class="goal">
  <b>End goal</b>
  <p>An agent that can do anything a person does on their phone, from one sentence, offline and private.
  We get there by making the AI smarter, not by hard-coding tasks.</p>
</div>
"""

if __name__ == "__main__":
    write_and_print("1-UMIP7-overview", page("UMIP7 overview", BODY, CSS, margin="14mm 16mm"))
