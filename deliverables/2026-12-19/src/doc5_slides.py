"""PDF 5: mock presentation slides (16:9) for the teammate's video, with what to say on every slide."""
from common import (MODEL_COLORS, MODELS, OUTCOME_COLORS, arrow, box, esc, grouped_bars, legend, load_round, page,
                    stacked_bars, svg, text, write_and_print)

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
    return (f'<div class="slide {cls}"><div class="num">{n} / 13</div><div class="kicker">{kicker}</div><h1>{title}</h1>'
            f'{f"<div class=lead>{lead}</div>" if lead else ""}<div class="content">{content}</div>'
            f'<div class="notes"><b>What to say:</b> {notes}</div></div>')


def mini_arch():
    o = f'<rect x="0" y="0" width="760" height="330" rx="24" fill="#f4f6f9" stroke="#7b8794" stroke-width="2"/>'
    o += text(18, 26, "Android phone", size=14, weight=600, fill="#52606d")
    o += f'<rect x="16" y="40" width="500" height="274" rx="14" fill="#eef4fc" stroke="#257de0" stroke-width="2"/>'
    o += text(30, 64, "UMIP7 app", size=15, weight=700, fill="#0f2a4a")
    o += box(30, 78, 220, 96, "Brain: small LLM", ["llama.cpp on the CPU", "0.8 to 1.2 B parameters"], size=14)
    o += box(280, 78, 220, 96, "Agent loop", ["plan, steps, safety,", "loop guard, done-check"], size=14, stroke="#257de0")
    o += box(30, 200, 220, 96, "Overlay", ["status, STOP button,", "Allow / Deny, pointer"], size=14)
    o += box(280, 200, 220, 96, "Eyes and hands", ["Accessibility: read the", "screen, tap, type, scroll"], size=14)
    o += arrow(252, 126, 278, 126, both=True)
    o += arrow(390, 176, 390, 198, both=True)
    o += arrow(278, 150, 252, 214)
    o += box(548, 40, 196, 274, "Other apps", ["Settings", "Clock", "Contacts", "Chrome", "... any app"], fill="#fff", size=14)
    o += arrow(502, 248, 546, 248, both=True)
    o += f'<rect x="790" y="40" width="210" height="150" rx="12" fill="#fdf2f2" stroke="#dc3c3d" stroke-width="1.6"/>'
    o += text(805, 68, "No internet", size=16, weight=700, fill="#9b1c1c")
    for i, ln in enumerate(["no INTERNET permission", "data never leaves", "the phone"]):
        o += text(805, 96 + i * 24, ln, size=14, fill="#333")
    o += f'<rect x="790" y="210" width="210" height="104" rx="12" fill="#fff8ec" stroke="#d99a2b" stroke-width="1.6"/>'
    o += text(805, 238, "You", size=16, weight=700)
    for i, ln in enumerate(["type the task, confirm", "the plan, press STOP"]):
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
    return stacked_bars(["Round 3", "Round 4"], parts, counts, width=620)


def build():
    s = []
    s.append(slide(1, "Progress update &middot; 19 December 2026", "UMIP7: an AI agent that lives on your phone",
                   "Type one sentence. A small AI model inside the phone, fully offline, operates your apps for you.",
                   "",
                   "Introduce the project in one breath: an assistant that does tasks on your phone by itself, using the apps you "
                   "already have, without the internet. Say this video covers what we built since last night, how we tested it, "
                   "what we learned, and what comes next.", cls="title"))
    s.append(slide(2, "The idea", "Why an on-phone, offline agent?", "",
                   '<div class="cols3">'
                   '<div class="card"><h3>The problem</h3>Everyday phone tasks take many taps across many screens: settings, '
                   'alarms, contacts, messages. Cloud AI agents need the internet and send your screen to a server.</div>'
                   '<div class="card"><h3>Our answer</h3>An agent that runs <b>entirely on the phone</b>: the AI model, the screen '
                   'reading and the tapping. Works with no signal, and your data never leaves the device.</div>'
                   '<div class="card"><h3>Our rule</h3><b>No hard-coded tasks.</b> No "set alarm" button in our code: the agent '
                   'does every task through the same general moves a person makes. New tasks need no new code.</div></div>',
                   "Explain the problem in plain words, then our two choices: everything on the phone (privacy, offline), and "
                   "no shortcuts (it must really operate the apps). This rule is why progress is harder, and why it is worth more."))
    s.append(slide(3, "Our brief", "What we committed to, and where we are", "",
                   '<table class="s"><tr><th>Goal</th><th>Status today</th></tr>'
                   '<tr><td>Deploy the model locally on a mobile phone</td><td><span class="chip g">Done on the emulator</span></td></tr>'
                   '<tr><td>Offline edge agentic automation</td><td><span class="chip y">Works, reliable only on simple tasks</span></td></tr>'
                   '<tr><td>Fully tested prototype</td><td><span class="chip y">Test system ready; agent not passing yet</span></td></tr>'
                   '<tr><td>Real-user use case, pitch deck, demo video</td><td><span class="chip r">Next, after reliability</span></td></tr></table>',
                   "Be honest and confident: the hard foundation is built (model on the phone, offline, operating apps). What is "
                   "missing is reliability on multi-step tasks. Do not claim the prototype is finished."))
    s.append(slide(4, "How it works", "From one sentence to a finished task", "",
                   '<div class="cols3" style="grid-template-columns: repeat(5, 1fr); gap: 10px">'
                   + "".join(f'<div class="card"><h3>{i}. {t}</h3>{d}</div>' for i, (t, d) in enumerate([
                       ("You type", "\"Turn on dark theme\""), ("Plan", "one sentence + the app to use; you confirm"),
                       ("Read", "the screen as a numbered list of buttons and text"),
                       ("Move", "the model picks ONE move: tap, type, scroll, back, open app, done"),
                       ("Check", "repeat until a second check confirms it is done, or you press STOP")], 1))
                   + '</div><div class="cols2" style="margin-top:16px"><div class="card"><h3>Safety built in</h3>'
                   'Plan confirmation &middot; STOP always on screen &middot; send, pay, delete and sign-in wait for your Allow &middot; '
                   'screen text is treated as data, never as instructions</div><div class="card"><h3>Every step is logged</h3>'
                   'The exact input and move of every step is saved on the phone: our training data for later.</div></div>',
                   "Walk through the five steps with the dark-theme example. Point out the safety features: the user stays in "
                   "control at every moment."))
    s.append(slide(5, "Architecture", "Everything lives inside one app on the phone", "", mini_arch(),
                   "The brain is a small language model run by llama.cpp on the phone's processor. The eyes and hands are "
                   "Android's Accessibility service. The overlay shows what the agent is doing and gives the user a STOP button. "
                   "The app has no internet permission at all. Installing it: build the APK, install it, switch on Accessibility, "
                   "copy in the model file (about 0.5 to 0.7 GB)."))
    s.append(slide(6, "Since last night", "What we built and did in about 19 hours", "",
                   '<div class="cols2"><div><ul class="big">'
                   '<li>Rebuilt the app <b>from scratch</b> for on-phone, offline use</li>'
                   '<li>Compiled llama.cpp into the app; 3 candidate models</li>'
                   '<li>Built a <b>benchmark system</b>: phone resets, real-state grading, watchdog</li>'
                   '<li>Ran <b>4 benchmark rounds</b> overnight and today</li></ul></div><div><ul class="big">'
                   '<li>Found and fixed <b>2 bugs in the app</b> and <b>3 in the grading</b></li>'
                   '<li>Improved the agent: loop guard, plan picks the app, smarter done-check</li>'
                   '<li>Built a PC replay tool: test ideas in seconds, not minutes</li>'
                   '<li>15 commits, all results written up</li></ul></div></div>',
                   "Give a sense of pace: a working on-device agent and a trustworthy test system in under a day. Mention that "
                   "reading the logs carefully found bugs that made the first results look much worse than they were."))
    s.append(slide(7, "How we test", "A fair benchmark, graded by the phone itself", "",
                   '<div class="cols2"><div class="card"><h3>Method</h3><ul>'
                   '<li>3 models: Qwen3.5-0.8B, LFM2.5-1.2B, MiniCPM5-1B</li>'
                   '<li>3 levels: very simple (open an app), simple (a setting), mid (alarm, new contact)</li>'
                   '<li>Same phone state before every run, airplane mode on</li>'
                   '<li>A hidden set of tasks to catch over-tuning</li></ul></div>'
                   '<div class="card"><h3>Pass = real result</h3>A run passes only if Android itself shows the result (dark mode '
                   'is on, the alarm exists, the contact is saved), <b>never</b> because the agent said "done". A watchdog stops '
                   'the test if the emulator crashes.</div></div>',
                   "Stress that the grading is strict and automatic. That is why the numbers are low but honest: they measure "
                   "what really happened on the phone."))
    s.append(slide(8, "Results", f"Four rounds: from {TOT[1][0]}/{TOT[1][1]} to real passes", "",
                   f'<div class="cols2" style="grid-template-columns: 1.25fr 1fr; align-items: start"><div>{legend(SERIES)}{results_chart()}</div>'
                   f'<div><table class="s"><tr><th>Round</th><th>Setup</th><th>Passed</th></tr>'
                   f'<tr><td>1</td><td>15 tasks &times; 3 runs (overnight)</td><td>{TOT[1][0]} / {TOT[1][1]}</td></tr>'
                   f'<tr><td>2</td><td>3 tasks, after bug fixes</td><td>{TOT[2][0]} / {TOT[2][1]}</td></tr>'
                   f'<tr><td>3</td><td>5 tasks, plan picks the app</td><td>{TOT[3][0]} / {TOT[3][1]}</td></tr>'
                   f'<tr><td>4</td><td>5 tasks, check fix</td><td>{TOT[4][0]} / {TOT[4][1]}</td></tr></table>'
                   f'<p class="small muted">Task sets differ between rounds; rounds 3 and 4 are directly comparable. No fine-tuning.</p></div></div>',
                   "Round 1 looked like total failure, but much of it was our own bugs. After the fixes, all three models pass "
                   "the simple 'open Settings' task, and MiniCPM does it in one step, 31 seconds. None passes the multi-step tasks "
                   "yet. Say clearly: this is the honest baseline we will improve from."))
    s.append(slide(9, "What goes wrong", "Two failure types, now clearly identified", "",
                   f'<div class="cols2"><div class="card"><h3 style="color:#b3261e">1. Says "done" too early</h3>'
                   f'Qwen opens Settings for "turn on dark theme", taps once, and declares success. Its own check agrees. '
                   f'For a user this is the worst failure: it claims a result that did not happen.</div>'
                   f'<div class="card"><h3 style="color:#8a5a00">2. Loops inside the right app</h3>'
                   f'MiniCPM and LFM reach Clock or Contacts, then tap the same few buttons until the step limit. They reach the '
                   f'right app but cannot find the route inside it.</div></div>'
                   f'<div style="margin-top:12px">{legend(list(OUTCOME_COLORS.items()))}{outcome_chart()}</div>',
                   "Explain the two failure types with the examples. Say that 'done too early' is easier to fix (checking is "
                   "easier than doing), and the loops need the agent to follow a route of sub-goals, which is our next step."))
    s.append(slide(10, "Issues we hit", "Problems along the way, and what we did", "",
                   '<table class="s"><tr><th>Problem</th><th>What we did</th></tr>'
                   '<tr><td>MiniCPM ran without its start token: half-broken all night</td><td>Fixed the prompt format for every model</td></tr>'
                   '<tr><td>Grading bugs: "Open Settings" could never pass; stopwatch read a stale screen</td><td>Fixed and proved every check on the phone</td></tr>'
                   '<tr><td>Emulator crashed overnight; a restart wiped the phone\'s logs</td><td>Cold boot only; logs copied to the PC after every run</td></tr>'
                   '<tr><td>Android system crash during round 4</td><td>Watchdog caught it; reboot; spoiled run redone</td></tr>'
                   '<tr><td>Small models answer yes/no almost at random</td><td>Let them reason first, chosen per model</td></tr></table>',
                   "Show that we treat results scientifically: when the numbers looked bad, we checked whether the test or the "
                   "agent was at fault before trusting them. Each problem has a fix in place."))
    s.append(slide(11, "Honest status", "Why there is no finished prototype yet", "",
                   '<div class="cols2"><ul class="big">'
                   '<li><b>The brain must be tiny.</b> To run offline on a normal phone, the model has 0.8 to 1.2 billion parameters, '
                   'hundreds of times smaller than cloud AI. Multi-step reasoning is hard at that size.</li>'
                   '<li><b>Simple tasks work; multi-step tasks do not yet.</b> A demo of only "open an app" would not show real value.</li></ul>'
                   '<ul class="big"><li><b>We refuse to fake it.</b> Hard-coding tasks would make a demo look perfect but would not be a real '
                   'agent. We keep the general approach.</li>'
                   '<li><b>We first had to make the measurements trustworthy</b>: half of today went into finding bugs in the app '
                   'and the grading, so that progress is real.</li></ul></div>',
                   "This is the key slide. Explain calmly: we are improving the agent's architecture so the small model makes better "
                   "decisions, instead of shipping a scripted demo. The foundation works; reliability is what we are building now."))
    s.append(slide(12, "Next steps", "What comes next", "",
                   '<div class="cols3"><div class="card"><h3>1. Honest "done"</h3>Two checks must agree before the agent says it '
                   'finished; no automatic acceptance after rejections.</div>'
                   '<div class="card"><h3>2. Sub-goal plans</h3>The plan already knows the route ("Settings, then Display, then Dark '
                   'theme"). Follow it step by step to stop the loops.</div>'
                   '<div class="card"><h3>3. Prove it</h3>Bigger benchmark, then a real phone, then the demo tasks, the use case, '
                   'the video and the pitch deck.</div></div>'
                   '<p class="big" style="margin-top:18px">Later: fine-tune our own model on the agent\'s run logs, which are already '
                   'being saved with every step.</p>',
                   "End on a clear plan: two concrete architecture improvements, then testing on a real phone and the demo. "
                   "Mention fine-tuning as the long-term path to a much stronger brain."))
    s.append(slide(13, "For the presenter", "How to make the video", "",
                   '<div class="cols2"><div class="card"><h3>Suggested flow (3 to 4 minutes)</h3><ol>'
                   '<li>Problem and idea (slides 1 to 2): 30 s</li><li>Brief and status (3): 20 s</li>'
                   '<li>How it works and architecture (4 to 5): 50 s</li><li>Progress and testing (6 to 7): 40 s</li>'
                   '<li>Results and failures (8 to 9): 50 s</li><li>Issues, honest status, next steps (10 to 12): 50 s</li></ol></div>'
                   '<div class="card"><h3>Do and don\'t</h3><ul>'
                   '<li><b>Do</b> show the app opening Settings by itself, live, in airplane mode</li>'
                   '<li><b>Do</b> show the STOP button and the plan confirmation</li>'
                   '<li><b>Do</b> show the benchmark chart and say the numbers plainly</li>'
                   '<li><b>Don\'t</b> claim it can do multi-step tasks yet</li>'
                   '<li><b>Don\'t</b> call it a finished prototype</li></ul></div></div>',
                   "Use this slide as a checklist while recording. The message to leave with viewers: a real, private, offline "
                   "phone agent exists and works on simple tasks; we know exactly why harder tasks fail, and how we will fix it."))
    write_and_print("5-UMIP7-mock-presentation", page("UMIP7 mock presentation", "".join(s), CSS, size="13.333in 7.5in", margin="0"))


if __name__ == "__main__":
    build()
