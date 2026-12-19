"""PDF 5: mock presentation slides (16:9) for the teammate's video, with what to say on every slide."""
from common import (MODEL_COLORS, MODELS, OUTCOME_COLORS, arrow, box, esc, grouped_bars, legend, load_round, page,
                    outcome_bars, svg, text, write_and_print)

CSS = """
body { font-size: 15pt; }
.slide { width: 13.333in; height: 7.5in; padding: 0.42in 0.6in 0.3in; position: relative; overflow: hidden;
         break-after: page; display: flex; flex-direction: column; }
.slide:last-child { break-after: auto; }
.slide h1 { font-size: 30pt; margin: 0 0 4px; color: #0f2a4a; }
.slide .kicker { font-size: 11pt; letter-spacing: 1.5px; text-transform: uppercase; color: #257de0; font-weight: 700; margin-bottom: 2px; }
.slide .lead { font-size: 17pt; color: #444; margin: 2px 0 10px; }
.content { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; padding-bottom: 10px; }
.notes { border-top: 2px solid #f2c26b; background: #fff8ec; margin: 0 -0.6in -0.3in; padding: 9px 0.6in 12px; font-size: 11.5pt;
         line-height: 1.35; color: #4a3a12; }
.notes b { color: #8a5a00; }
.num { position: absolute; top: 0.25in; right: 0.45in; font-size: 10pt; color: #9aa5b1; }
.slide ul { margin: 4px 0; padding-left: 24px; }
.slide li { margin: 9px 0; }
.big { font-size: 19.5pt; line-height: 1.38; }
.card { border: 1px solid #dfe5ec; border-radius: 14px; padding: 16px 20px; background: #f8fafc; font-size: 17.5pt; line-height: 1.4; }
.card h3 { margin: 0 0 8px; font-size: 20pt; color: #0f2a4a; }
.cols2 { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.cols3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; }
.chip { display: inline-block; padding: 3px 14px; border-radius: 14px; font-size: 15pt; font-weight: 600; }
.g { background: #e3f6e7; color: #0b6b1d; } .y { background: #fff1cf; color: #7a5200; } .r { background: #fde4e4; color: #9b1c1c; }
.title { background: linear-gradient(135deg, #0f2a4a 0%, #1c4f8a 100%); color: #fff; }
.title h1 { color: #fff; font-size: 44pt; margin-top: 1.2in; }
.title .lead { color: #d6e4f5; font-size: 20pt; }
.title .kicker { color: #9cc4f2; }
.title .notes { background: rgba(255,255,255,0.1); border-top-color: rgba(255,255,255,0.3); color: #e8eef7; }
.title .notes b { color: #ffd98a; }
table.s { font-size: 17pt; } table.s th, table.s td { padding: 11px 14px; }
"""

R = {n: load_round(n) for n in (1, 2, 3, 4)}
TOT = {n: (sum(r["pass"] == "1" for r in R[n]), len(R[n])) for n in R}
SERIES = [(m, MODEL_COLORS[m]) for m in MODELS]


def slide(n, kicker, title, lead, content, notes, cls=""):
    return (f'<div class="slide {cls}"><div class="num">{n} / 12</div><div class="kicker">{kicker}</div><h1>{title}</h1>'
            f'{f"<div class=lead>{lead}</div>" if lead else ""}<div class="content">{content}</div>'
            f'<div class="notes"><b>What to say:</b> {notes}</div></div>')


def mini_arch():
    o = f'<rect x="0" y="0" width="760" height="330" rx="24" fill="#f4f6f9" stroke="#7b8794" stroke-width="2"/>'
    o += text(18, 26, "Android phone", size=14, weight=600, fill="#52606d")
    o += f'<rect x="16" y="40" width="500" height="274" rx="14" fill="#eef4fc" stroke="#257de0" stroke-width="2"/>'
    o += text(30, 64, "UMIP7 app", size=15, weight=700, fill="#0f2a4a")
    o += box(30, 78, 220, 96, "AI brain", ["Small model, on the CPU"], size=14)
    o += box(280, 78, 220, 96, "Agent", ["Runs the steps safely"], size=14, stroke="#257de0")
    o += box(30, 200, 220, 96, "Overlay", ["Status and STOP button"], size=14)
    o += box(280, 200, 220, 96, "Eyes and hands", ["Reads, taps, types"], size=14)
    o += arrow(252, 126, 278, 126, both=True)
    o += arrow(390, 176, 390, 198, both=True)
    o += arrow(278, 150, 252, 214)
    o += box(548, 40, 196, 274, "Other apps", ["Settings", "Clock", "Contacts", "Chrome", "... any app"], fill="#fff", size=14)
    o += arrow(502, 248, 546, 248, both=True)
    o += f'<rect x="790" y="40" width="210" height="150" rx="12" fill="#fdf2f2" stroke="#dc3c3d" stroke-width="1.6"/>'
    o += text(805, 68, "No internet", size=16, weight=700, fill="#9b1c1c")
    for i, ln in enumerate(["Nothing leaves", "the phone"]):
        o += text(805, 96 + i * 24, ln, size=14, fill="#333")
    o += f'<rect x="790" y="210" width="210" height="104" rx="12" fill="#fff8ec" stroke="#d99a2b" stroke-width="1.6"/>'
    o += text(805, 238, "You", size=16, weight=700)
    for i, ln in enumerate(["Type, confirm, stop"]):
        o += text(805, 264 + i * 24, ln, size=14, fill="#333")
    o += arrow(788, 262, 762, 262)
    return svg(1000, 332, o)


def results_chart():
    groups = [f"Round {n}\n{TOT[n][1]} runs" for n in (1, 2, 3, 4)]
    vals = [[100 * sum(r["pass"] == "1" for r in R[n] if r["m"] == m) / max(1, sum(1 for r in R[n] if r["m"] == m))
             for m in MODELS] for n in (1, 2, 3, 4)]
    return grouped_bars(groups, SERIES, vals, 50, "Pass rate (% of runs)", width=720, height=340, fmt=lambda v: f"{v:.0f}%")


def outcome_chart():
    parts = list(OUTCOME_COLORS.items())
    counts = [[sum(1 for r in R[n] if r["outcome_class"] == p) for p, _ in parts] for n in (3, 4)]
    return outcome_bars(["Round 3\n15 runs", "Round 4\n15 runs"], parts, counts, width=620, height=230)


def build():
    s = []
    s.append(slide(1, "Progress update", "UMIP7", "An AI agent that lives on your phone. Fully offline.", "",
                   "Introduce UMIP7: it does tasks on your phone by itself, with no internet.", cls="title"))
    s.append(slide(2, "The idea", "Why we built it", "",
                   '<div class="cols3">'
                   '<div class="card"><h3>Problem</h3>Phone tasks take many taps. Cloud AI needs the internet.</div>'
                   '<div class="card"><h3>Our answer</h3>An AI that does it for you, on the phone, offline.</div>'
                   '<div class="card"><h3>Our rule</h3>No hard-coded tasks. It really uses the apps.</div></div>',
                   "Private, offline, and no shortcuts."))
    s.append(slide(3, "Status", "Where we are", "",
                   '<table class="s">'
                   '<tr><td>AI model on the phone, offline</td><td><span class="chip g">Done</span></td></tr>'
                   '<tr><td>Agent does tasks by itself</td><td><span class="chip y">Simple tasks only</span></td></tr>'
                   '<tr><td>Fully tested prototype</td><td><span class="chip r">Not yet</span></td></tr>'
                   '<tr><td>Demo video and pitch deck</td><td><span class="chip r">Next</span></td></tr></table>',
                   "The foundation works. Reliability on harder tasks is what we're building now."))
    s.append(slide(4, "How it works", "From one sentence to a finished task", "",
                   '<div class="cols3" style="grid-template-columns: repeat(5, 1fr); gap: 12px">'
                   + "".join(f'<div class="card" style="text-align:center"><h3>{i}</h3>{t}</div>' for i, t in enumerate(
                       ["Type a task", "Plan and confirm", "Read the screen", "Tap or type", "Check: done?"], 1))
                   + '</div>',
                   "Use one example, like \"turn on dark theme\". Mention the Stop button."))
    s.append(slide(5, "Architecture", "Everything runs inside the phone", "", mini_arch(),
                   "The AI brain, the eyes and hands, and the Stop button all live in one app. No internet."))
    s.append(slide(6, "Progress", "What we have done", "",
                   '<div class="cols2"><ul class="big">'
                   '<li>Built the app from scratch</li><li>Put the AI model inside it</li></ul>'
                   '<ul class="big"><li>Built a fair test system</li><li>Ran 4 benchmark rounds</li></ul></div>',
                   "A working on-phone agent and a test system we can trust."))
    s.append(slide(7, "How we test", "A fair benchmark", "",
                   '<div class="cols3">'
                   '<div class="card"><h3>3 models</h3>Qwen, LFM, MiniCPM (0.8 to 1.2 B)</div>'
                   '<div class="card"><h3>3 levels</h3>Very simple, simple, mid</div>'
                   '<div class="card"><h3>Strict pass</h3>Only if the phone really shows the result</div></div>',
                   "The numbers are low but honest."))
    s.append(slide(8, "Results", "Four benchmark rounds", "",
                   f'<div class="cols2" style="grid-template-columns: 1.3fr 1fr; align-items: center"><div>{legend(SERIES)}{results_chart()}</div>'
                   f'<div><table class="s"><tr><th>Round</th><th>Passed</th></tr>'
                   f'<tr><td>1</td><td>{TOT[1][0]} / {TOT[1][1]}</td></tr><tr><td>2</td><td>{TOT[2][0]} / {TOT[2][1]}</td></tr>'
                   f'<tr><td>3</td><td>{TOT[3][0]} / {TOT[3][1]}</td></tr><tr><td>4</td><td>{TOT[4][0]} / {TOT[4][1]}</td></tr></table></div></div>',
                   "Round 1 had bugs on our side. After fixing them, simple tasks pass. Harder tasks don't yet."))
    s.append(slide(9, "What goes wrong", "Two main problems", "",
                   f'<div class="cols2" style="align-items: center"><div>'
                   f'<div class="card" style="margin-bottom:14px"><h3 style="color:#b3261e">Says "done" too early</h3>Stops before the task is finished.</div>'
                   f'<div class="card"><h3 style="color:#8a5a00">Loops</h3>Finds the right app, but gets lost inside it.</div></div>'
                   f'<div>{legend(outcome_chart()[1])}{outcome_chart()[0]}</div></div>',
                   "We know exactly why it fails. That tells us what to fix."))
    s.append(slide(10, "Honest status", "Why no prototype yet", "",
                   '<ul class="big">'
                   '<li>The AI must be <b>tiny</b> to run offline on a phone</li>'
                   '<li>Simple tasks work. <b>Multi-step tasks don\'t yet</b></li>'
                   '<li>We <b>won\'t fake it</b> with hard-coded tasks</li></ul>',
                   "We're making the agent smarter instead of scripting a demo."))
    s.append(slide(11, "Next steps", "What comes next", "",
                   '<div class="cols3">'
                   '<div class="card"><h3>1. Honest "done"</h3>Only finish when it really is</div>'
                   '<div class="card"><h3>2. Step-by-step plans</h3>Follow the route, stop the loops</div>'
                   '<div class="card"><h3>3. Prove it</h3>Real phone, demo video, pitch deck</div></div>',
                   "End with a clear plan."))
    s.append(slide(12, "For the presenter", "How to make the video", "",
                   '<div class="cols2"><div class="card"><h3>Flow (3 to 4 min)</h3><ol>'
                   '<li>Idea and status</li><li>How it works</li><li>Results</li><li>What\'s next</li></ol></div>'
                   '<div class="card"><h3>Do and don\'t</h3><ul>'
                   '<li><b>Do</b> show it opening Settings, offline</li>'
                   '<li><b>Do</b> show the Stop button</li>'
                   '<li><b>Don\'t</b> say it does multi-step tasks yet</li></ul></div></div>',
                   "Keep it simple: it works on simple tasks, and we know how to make it better."))
    write_and_print("5-UMIP7-mock-presentation", page("UMIP7 mock presentation", "".join(s), CSS, size="13.333in 7.5in", margin="0"))


if __name__ == "__main__":
    build()
