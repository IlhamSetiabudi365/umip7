"""PDF 4: all four benchmark rounds as tables and charts, with the events of each round and the changes between them."""
import statistics

from common import (MODEL_COLORS, MODELS, OUTCOME_COLORS, TASKS, esc, grouped_bars, legend, load_round, page,
                    stacked_bars, write_and_print)

CSS = """
.round { break-before: page; }
.next { margin-top: 18px; }
.chart { border: 1px solid #ececec; border-radius: 8px; padding: 8px 10px 4px; margin: 6px 0 4px; break-inside: avoid; }
.chart .t { font-weight: 600; font-size: 10pt; }
.chart .c { font-size: 8.8pt; color: #666; margin-top: 2px; }
.meta { display: grid; grid-template-columns: 110px 1fr; gap: 1px 10px; font-size: 9.4pt; margin: 4px 0 6px; }
.meta b { color: #444; }
td.cell { text-align: center; white-space: nowrap; }
"""

ROUNDS = {n: load_round(n) for n in (1, 2, 3, 4)}
OUT_PARTS = list(OUTCOME_COLORS.items())
SERIES = [(m, MODEL_COLORS[m]) for m in MODELS]

META = {
    1: dict(when="19 Dec, 00:00 to 05:08 (overnight)", agent="commit 1f6dcc0 (first version), 25-step limit",
            tasks="15 tasks: 5 per level (L1 very simple, L2 simple, L3 mid)", runs="3 runs per task per model, greedy decoding",
            note="Stopped at 125 of 135 runs: the emulator crashed at 05:08 (MiniCPM's last 10 runs never ran). Hidden set not run."),
    2: dict(when="19 Dec, 10:58 to 11:19", agent="commit eb7ea95 + harness 086ec89, 15-step limit",
            tasks="3 tasks: L1-1, L2-1, L3-2 (one per level)", runs="1 run per task per model, greedy decoding",
            note="First round after the prompt-format and grading fixes."),
    3: dict(when="19 Dec, 12:48 to 13:19", agent="commit b64b479 (plan picks the app), 15-step limit",
            tasks="5 tasks: L1-1, L2-1, L2-4, L3-1, L3-2", runs="1 run per task per model, greedy decoding",
            note="Watchdog added during this round: no problems found."),
    4: dict(when="19 Dec, 14:37 to 15:35", agent="commit 4705430 (no check right after the plan's open), 15-step limit",
            tasks="Same 5 tasks as round 3", runs="1 run per task per model, greedy decoding",
            note="Android system crash on the emulator spoiled one run; the watchdog caught it and that run was redone after a reboot."),
}


def outcome_counts(rows, key):
    cats = sorted({key(r) for r in rows}, key=lambda c: (MODELS + [c]).index(c) if c in MODELS else 99)
    counts = [[sum(1 for r in rows if key(r) == c and r["outcome_class"] == p) for p, _ in OUT_PARTS] for c in cats]
    return cats, counts


def chart(title, svg_html, caption, leg=None):
    return (f'<div class="chart"><div class="t">{esc(title)}</div>{leg or ""}{svg_html}'
            f'<div class="c">{caption}</div></div>')


def meta(n):
    m = META[n]
    return (f'<div class="meta"><b>When</b><span>{m["when"]}</span><b>Agent version</b><span>{m["agent"]}</span>'
            f'<b>Tasks</b><span>{m["tasks"]}</span><b>Runs</b><span>{m["runs"]}</span>'
            f'<b>Note</b><span>{m["note"]}</span></div>')


def cell(r):
    if r is None:
        return '<td class="cell muted">not run</td>'
    if r["outcome_class"].startswith("Harness"):
        return '<td class="cell harn">harness error</td>'
    if r["pass"] == "1":
        st = "step" if r["steps"] == "1" else "steps"
        return f'<td class="cell pass">&#10003; {r["steps"]} {st}, {float(r["seconds"]):.0f}s</td>'
    lab = "done too early" if r["outcome_class"] == "Said done too early" else "loop"
    return f'<td class="cell fail">&#10007; {lab} ({r["steps"]})</td>'


def task_table(n):
    rows = ROUNDS[n]
    tasks = list(dict.fromkeys(r["task"] for r in rows))
    out = '<table><tr><th>Task</th>' + "".join(f'<th class="c">{m}</th>' for m in MODELS) + "</tr>"
    for t in tasks:
        out += f"<tr><td><b>{t}</b> {esc(TASKS[t])}</td>"
        for m in MODELS:
            out += cell(next((r for r in rows if r["task"] == t and r["m"] == m), None))
        out += "</tr>"
    out += "<tr><th>Passed</th>" + "".join(
        f'<th class="c">{sum(r["pass"] == "1" for r in rows if r["m"] == m)} / {sum(1 for r in rows if r["m"] == m)}</th>' for m in MODELS)
    return out + "</tr></table>"


def round1_table():
    rows = ROUNDS[1]
    out = '<table><tr><th>Model</th><th class="c">Level 1 (very simple)</th><th class="c">Level 2 (simple)</th><th class="c">Level 3 (mid)</th><th class="c">Total</th><th>Main failure</th></tr>'
    for m in MODELS:
        rs = [r for r in rows if r["m"] == m]
        cells = ""
        for lv in "123":
            x = [r for r in rs if r["level"] == lv]
            cells += f'<td class="c">{sum(r["pass"] == "1" for r in x)} / {len(x)}</td>'
        fails = [r["outcome_class"] for r in rs if r["pass"] != "1"]
        top = max(set(fails), key=fails.count)
        out += f'<tr><td><b>{m}</b></td>{cells}<td class="c"><b>{sum(r["pass"] == "1" for r in rs)} / {len(rs)}</b></td><td>{esc(top)}</td></tr>'
    return out + "</table>"


def overall():
    groups, vals, labels = [], [], []
    for n in (1, 2, 3, 4):
        rows = ROUNDS[n]
        groups.append(f"Round {n}\n{len(rows)} runs")
        vals.append([100 * sum(r["pass"] == "1" for r in rows if r["m"] == m) / max(1, sum(1 for r in rows if r["m"] == m)) for m in MODELS])
    g1 = grouped_bars(groups, SERIES, vals, 50, "Pass rate (% of runs)", fmt=lambda v: f"{v:.0f}%")
    cats = [f"Round {n}" for n in (1, 2, 3, 4)]
    counts = [[sum(1 for r in ROUNDS[n] if r["outcome_class"] == p) for p, _ in OUT_PARTS] for n in (1, 2, 3, 4)]
    g2 = stacked_bars(cats, OUT_PARTS, counts)
    return g1, g2


def speed_table():
    out = '<table><tr><th>Model</th><th class="c">Seconds per step (median, all rounds)</th><th class="c">Peak app RAM (PSS)</th><th class="c">Model file</th></tr>'
    size = {"Qwen3.5-0.8B": "0.53 GB", "LFM2.5-1.2B": "0.73 GB", "MiniCPM5-1B": "0.69 GB"}
    for m in MODELS:
        rs = [r for n in ROUNDS for r in ROUNDS[n] if r["m"] == m and r["sec_per_step"] not in ("", "0")]
        sps = statistics.median(float(r["sec_per_step"]) for r in rs)
        pss = max(float(r["peak_pss_mb"]) for n in ROUNDS for r in ROUNDS[n] if r["m"] == m)
        out += f'<tr><td><b>{m}</b></td><td class="c">{sps:.1f} s</td><td class="c">{pss / 1024:.2f} GB</td><td class="c">{size[m]}</td></tr>'
    return out + "</table>"


def build():
    g1, g2 = overall()
    tot = {n: (sum(r["pass"] == "1" for r in ROUNDS[n]), len(ROUNDS[n])) for n in ROUNDS}
    body = f"""
<h1>UMIP7 benchmark: four rounds on 18 to 19 December 2026</h1>
<div class="sub">Three small models running inside the app on the Android emulator, fully offline, no fine-tuning. Every result is graded
from Android's real state (settings, alarms, contacts, the app in front), never from the agent saying "done".</div>

<div class="callout"><b>Headline:</b> round 1 scored {tot[1][0]} of {tot[1][1]}, but much of that was our own bugs. After fixing them and
improving the agent: round 2 {tot[2][0]} of {tot[2][1]}, round 3 {tot[3][0]} of {tot[3][1]}, round 4 {tot[4][0]} of {tot[4][1]}.
Simple "open an app" tasks pass; multi-step tasks do not yet.</div>

<h2>The four rounds at a glance</h2>
<table>
<tr><th>Round</th><th>When</th><th>Tasks &times; models &times; runs</th><th>Agent version</th><th class="c">Passed</th></tr>
<tr><td><b>1</b></td><td>00:00 to 05:08</td><td>15 &times; 3 &times; 3 (stopped at 125 runs)</td><td>first version, 25 steps</td><td class="c">{tot[1][0]} / {tot[1][1]}</td></tr>
<tr><td><b>2</b></td><td>10:58 to 11:19</td><td>3 &times; 3 &times; 1</td><td>format + grading fixes, per-model check, 15 steps</td><td class="c">{tot[2][0]} / {tot[2][1]}</td></tr>
<tr><td><b>3</b></td><td>12:48 to 13:19</td><td>5 &times; 3 &times; 1</td><td>+ plan picks the app</td><td class="c">{tot[3][0]} / {tot[3][1]}</td></tr>
<tr><td><b>4</b></td><td>14:37 to 15:35</td><td>5 &times; 3 &times; 1</td><td>+ no check right after the plan's open</td><td class="c">{tot[4][0]} / {tot[4][1]}</td></tr>
</table>

{chart("Pass rate per model, all four rounds", g1,
       "Rounds 1 to 4. Each bar is passed runs divided by that model's runs in that round. The task sets differ: round 1 used 15 tasks "
       "(MiniCPM 35 runs, the others 45), round 2 used 3 tasks, rounds 3 and 4 used the same 5 tasks. So compare rounds 3 and 4 directly, "
       "and read the others as direction only.", legend(SERIES))}
{chart("How every run ended, per round (all models together)", g2,
       "Rounds 1 to 4, counts of runs. 'Harness error' rows are not model results: in round 1, MiniCPM's plan crashed before the agent "
       "moved (9 runs). 'Loop / step limit' includes runs that hit the step limit.", legend(OUT_PARTS))}

<h2>Speed and memory</h2>
{speed_table()}
<p class="small muted">Emulator: Android 17, x86_64, 6 cores, about 4 GB RAM (about 2.1 GB free for apps). A real phone is expected to be faster.</p>
"""
    # per-round sections
    for n in (1, 2, 3, 4):
        rows = ROUNDS[n]
        cats, counts = outcome_counts(rows, lambda r: r["m"])
        body += f'<div class="round"><h2>Round {n}{" (overnight)" if n == 1 else ""}</h2>{meta(n)}'
        if n == 1:
            body += round1_table()
            body += ('<p class="small">Tasks: L1-1 to L1-5 (open Settings, Clock, Contacts, Files; Clock Stopwatch tab), L2-1 to L2-5 '
                     '(dark theme, screen timeout 10 min, adaptive brightness, start stopwatch, Do Not Disturb), L3-1 to L3-5 '
                     '(new contact with phone, alarm 6:45 AM, dark theme + timeout, brightness + Do Not Disturb, new contact with email).</p>')
        else:
            body += task_table(n)
        body += chart(f"Round {n}: how each model's runs ended", stacked_bars(cats, OUT_PARTS, counts),
                      f"Round {n}. Number of runs per outcome, per model.", legend(OUT_PARTS))
        body += "</div>"

    body += """
<div class="round"><h2>What happened in each round</h2>
<h3>Round 1 (overnight, 00:00 to 05:08)</h3>
<ul>
<li><b>Qwen3.5-0.8B</b> said "done" at step 1 in every level 1 run, without doing anything (45 of 45 runs "done too early").</li>
<li><b>LFM2.5-1.2B</b> almost always used all 25 steps (44 loops). Its one pass (Stopwatch tab) also used all 25 steps: it got there by chance.</li>
<li><b>MiniCPM5-1B</b> looped or wrote junk text; 9 runs crashed at the plan stage. We later found it was running <b>without its start token</b>,
    so these results say little about the model itself.</li>
<li>"Open the Settings app" <b>could never pass</b>: the grading looked for <code>com.android.settings</code>, but the task is named
    <code>com.android.settings.root</code>.</li>
<li>The emulator crashed at 05:08. Restarting it later loaded an old snapshot, which wiped the phone-side run logs.</li>
</ul>
<h3>Round 2 (10:58 to 11:19)</h3>
<ul>
<li>Qwen passed "Open the Settings app" in 1 step (16 s), the first clean pass.</li>
<li>All other failures were real model mistakes (checked in every log): Qwen and LFM ended on the wrong screen because the
    "is it done?" check said yes there (for example "dark theme applied" in an unrelated app); MiniCPM opened Settings but its check said no, so it left.</li>
<li>No model found the route for dark theme or the alarm.</li>
</ul>
<h3>Round 3 (12:48 to 13:19)</h3>
<ul>
<li>The plan now picks the app: Qwen picked right 5 of 5, LFM 4 of 5, MiniCPM 3 of 5.</li>
<li>4 passes: Qwen and MiniCPM on Settings (clean), LFM on Settings and Stopwatch (end state only: it was still tapping when the step limit hit).</li>
<li>New false finish: the check right after the plan opened the app said "Settings is open, done" for dark theme and the alarm (Qwen, step 1).</li>
<li>Watchdog ran alongside: no problems.</li>
</ul>
<h3>Round 4 (14:37 to 15:35)</h3>
<ul>
<li>Qwen no longer stopped at step 1; it worked 3 to 6 steps, then still said "done" too early, and its check agreed (once it was let through
    by the "accept after 2 rejections" rule).</li>
<li>MiniCPM's Settings pass became clean: 1 step, 31 s (round 3: 15 steps, 271 s). LFM's lucky Settings pass from round 3 disappeared.</li>
<li>The emulator's Android system crashed ("the system died"), which broke screen reading and the agent's accessibility service. The
    watchdog stopped with an alert; the phone was rebooted and only that run was redone.</li>
</ul>

<h2>What we changed to make the agent better</h2>
<table>
<tr><th>Before round</th><th>Change</th><th>Why (evidence)</th></tr>
<tr><td class="c"><b>2</b></td><td>Add the BOS start token when the model's template asks for it</td><td>MiniCPM gave empty answers to simple questions without it</td></tr>
<tr><td class="c"><b>2</b></td><td>Add the empty think block for thinking models (Qwen, MiniCPM)</td><td>Their templates always add it when thinking is off</td></tr>
<tr><td class="c"><b>2</b></td><td>Loop guard for every move: a move that changed nothing or was denied is blocked until the screen changes</td><td>Scroll repeated 24 times, a denied tap 10 times</td></tr>
<tr><td class="c"><b>2</b></td><td>"Done" offered only after progress; one unanswered question at most; plain-word questions; light repetition penalty</td><td>Step-1 "done"s and junk text in round 1</td></tr>
<tr><td class="c"><b>2</b></td><td>Done-check reasons first, style chosen per model on non-benchmark cases (MiniCPM thinks; others Goal / Now / Answer)</td><td>Plain yes/no was close to a coin flip</td></tr>
<tr><td class="c"><b>2</b></td><td>Step limit 25 to 15; grading fixes (Settings task name, alarm AM/PM)</td><td>Faster failing runs; L1-1 could never pass</td></tr>
<tr><td class="c"><b>3</b></td><td>The plan picks an installed app and the run starts there; the automatic check only fires in that app</td><td>Agents started on the home screen and wandered; Qwen picked right 14 of 15 on non-benchmark tasks</td></tr>
<tr><td class="c"><b>3</b></td><td>Stopwatch graded from Clock's notification; no stale screen dumps</td><td>A running stopwatch broke the screen dump</td></tr>
<tr><td class="c"><b>4</b></td><td>No done-check right after the plan opens the app</td><td>It confirmed the app, not the task (round 3 false finishes)</td></tr>
<tr><td class="c"><b>4</b></td><td>Runner restarts the accessibility service before every run; watchdog</td><td>Emulator crash left the service half-dead</td></tr>
</table>
<p class="small muted">Rule kept throughout: no task-specific code or prompts. Every change is general, and changes were measured on tasks
outside the benchmark (and sanity-checked on the hidden set), never tuned to the benchmark tasks.</p>
</div>
"""
    write_and_print("4-UMIP7-benchmark-results", page("UMIP7 benchmark results", body, CSS))


if __name__ == "__main__":
    build()
