"""PDF 3: the progress report as 16:9 slides, in the same style as the mock presentation. Kept short on purpose."""
from common import page, write_and_print
from doc5_slides import CSS as SLIDE_CSS, SERIES, TOT, legend, outcome_chart, results_chart

CSS = SLIDE_CSS + """
.stages { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.stage { border-radius: 14px; padding: 16px 18px; background: #f8fafc; border: 1px solid #dfe5ec; font-size: 16pt; }
.stage b { display: block; font-size: 18pt; color: #0f2a4a; margin-bottom: 4px; }
table.cmp td:first-child { font-weight: 600; color: #0f2a4a; width: 22%; }
table.cmp td.old { color: #777; }
table.cmp td.new { color: #0b6b1d; font-weight: 600; }
.stage .n { display: inline-block; width: 30px; height: 30px; border-radius: 50%; background: #257de0; color: #fff;
            text-align: center; line-height: 30px; font-size: 13pt; font-weight: 700; margin-bottom: 8px; }
"""

TOTAL = 12


def slide(n, kicker, title, content, cls=""):
    return (f'<div class="slide {cls}"><div class="num">{n} / {TOTAL}</div><div class="kicker">{kicker}</div><h1>{title}</h1>'
            f'<div class="content">{content}</div></div>')


def stage(i, title, text):
    return f'<div class="stage"><span class="n">{i}</span><b>{title}</b>{text}</div>'


def build():
    s = []
    s.append(slide(1, "Progress report", "UMIP7",
                   '<div class="lead" style="font-size:22pt">An AI agent that lives on your phone. Fully offline.</div>'
                   '<div class="lead">Status as of 19 December 2026</div>', cls="title"))
    s.append(slide(2, "In short", "Where we are",
                   '<ul class="big" style="font-size:24pt">'
                   '<li>We switched to <b>edge AI</b>: the AI now runs <b>inside the phone, offline</b></li>'
                   '<li>It uses other apps <b>by itself</b></li>'
                   '<li><b>Simple tasks work.</b> Multi-step tasks don\'t yet</li></ul>'))
    s.append(slide(3, "What changed", "From the original plan to now",
                   '<table class="s cmp"><tr><th></th><th>Original plan</th><th>Now</th></tr>'
                   '<tr><td>AI model</td><td class="old">Large cloud AI</td><td class="new">Small edge AI (0.8 to 1.2 B)</td></tr>'
                   '<tr><td>Where it runs</td><td class="old">On a server</td><td class="new">Inside the phone</td></tr>'
                   '<tr><td>Internet</td><td class="old">Needed (API key)</td><td class="new">Not needed: fully offline</td></tr>'
                   '<tr><td>Privacy</td><td class="old">Screens sent to the cloud</td><td class="new">Nothing leaves the phone</td></tr>'
                   '<tr><td>Code</td><td class="old">Older prototype</td><td class="new">Rebuilt from scratch</td></tr></table>'))
    s.append(slide(4, "What we did", "From idea to a working agent",
                   '<div class="stages">'
                   + stage(1, "Plan", "Edge AI, offline, no hard-coded tasks")
                   + stage(2, "Build", "The app, the AI engine, safety")
                   + stage(3, "Test", "A fair benchmark, graded by the phone")
                   + stage(4, "Improve", "Fix, re-test, repeat: 4 rounds")
                   + '</div>'))
    s.append(slide(5, "What we built", "The pieces",
                   '<div class="cols2">'
                   '<div class="card"><h3>The app</h3>Reads the screen, taps and types</div>'
                   '<div class="card"><h3>The AI engine</h3>Runs the model on the phone\'s CPU</div>'
                   '<div class="card"><h3>Safety</h3>Plan confirmation, Stop button, approvals</div>'
                   '<div class="card"><h3>Test system</h3>Benchmark, watchdog, run logs</div></div>'))
    s.append(slide(6, "Benchmark", "How we test",
                   '<div class="cols3">'
                   '<div class="card"><h3>3 models</h3>Qwen3.5-0.8B, LFM2.5-1.2B, MiniCPM5-1B</div>'
                   '<div class="card"><h3>3 levels</h3>Very simple, simple, mid</div>'
                   '<div class="card"><h3>Strict pass</h3>Only if the phone really shows the result</div></div>'))
    s.append(slide(7, "Benchmark", "Results: four rounds",
                   f'<div class="cols2" style="grid-template-columns: 1.3fr 1fr; align-items: center"><div>{legend(SERIES)}{results_chart()}</div>'
                   f'<div><table class="s"><tr><th>Round</th><th>Passed</th></tr>'
                   f'<tr><td>1</td><td>{TOT[1][0]} / {TOT[1][1]}</td></tr><tr><td>2</td><td>{TOT[2][0]} / {TOT[2][1]}</td></tr>'
                   f'<tr><td>3</td><td>{TOT[3][0]} / {TOT[3][1]}</td></tr><tr><td>4</td><td>{TOT[4][0]} / {TOT[4][1]}</td></tr></table></div></div>'))
    s.append(slide(8, "Benchmark", "What changed in each round",
                   '<table class="s"><tr><th>Round</th><th>Tasks</th><th>What was new</th><th>Passed</th></tr>'
                   f'<tr><td>1</td><td>15 &times; 3 runs</td><td>First version</td><td>{TOT[1][0]} / {TOT[1][1]}</td></tr>'
                   f'<tr><td>2</td><td>3</td><td>Bug fixes in the app and tests</td><td>{TOT[2][0]} / {TOT[2][1]}</td></tr>'
                   f'<tr><td>3</td><td>5</td><td>The plan picks the right app</td><td>{TOT[3][0]} / {TOT[3][1]}</td></tr>'
                   f'<tr><td>4</td><td>5</td><td>Removed a check that stopped too early</td><td>{TOT[4][0]} / {TOT[4][1]}</td></tr></table>'))
    s.append(slide(9, "Benchmark", "Why runs fail",
                   f'<div class="cols2" style="align-items: center"><div>'
                   f'<div class="card" style="margin-bottom:14px"><h3 style="color:#b3261e">Says "done" too early</h3>Stops before the task is finished</div>'
                   f'<div class="card"><h3 style="color:#8a5a00">Loops</h3>Finds the right app, then gets lost</div></div>'
                   f'<div>{legend(outcome_chart()[1])}{outcome_chart()[0]}</div></div>'))
    s.append(slide(10, "Problems we fixed", "What we fixed along the way",
                   '<table class="s"><tr><th>Problem</th><th>Fix</th></tr>'
                   '<tr><td>One model was set up wrong</td><td>Fixed the prompt format</td></tr>'
                   '<tr><td>Some tests could never pass</td><td>Fixed every test</td></tr>'
                   '<tr><td>Agent repeated the same move</td><td>Useless moves are blocked</td></tr>'
                   '<tr><td>Agent started in the wrong app</td><td>The plan picks the app</td></tr>'
                   '<tr><td>Emulator crashes</td><td>Watchdog, logs saved</td></tr></table>'))
    s.append(slide(11, "Status", "Against our goals",
                   '<table class="s">'
                   '<tr><td>Edge AI on the phone, offline</td><td><span class="chip g">Done</span></td></tr>'
                   '<tr><td>Agent does tasks by itself</td><td><span class="chip y">Simple tasks only</span></td></tr>'
                   '<tr><td>Fully tested prototype</td><td><span class="chip r">Not yet</span></td></tr>'
                   '<tr><td>Use case, demo video, pitch deck</td><td><span class="chip r">Next</span></td></tr></table>'))
    s.append(slide(12, "Next", "What's next",
                   '<div class="cols3">'
                   '<div class="card"><h3>1. Honest "done"</h3>Only finish when it really is</div>'
                   '<div class="card"><h3>2. Step-by-step plans</h3>Follow the route, stop the loops</div>'
                   '<div class="card"><h3>3. Prove it</h3>Bigger tests, a real phone, the demo</div></div>'))
    write_and_print("3-UMIP7-progress-report", page("UMIP7 progress report", "".join(s), CSS, size="13.333in 7.5in", margin="0"))


if __name__ == "__main__":
    build()
