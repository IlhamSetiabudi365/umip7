"""PDF 4: all four benchmark rounds as tables and charts, with the events of each round and the changes between them."""
import statistics

from common import (MODEL_COLORS, MODELS, OUTCOME_COLORS, TASKS, esc, grouped_bars, legend, load_round, page,
                    outcome_bars, write_and_print)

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
    1: "15 tasks, 3 runs each. First version of the agent. Stopped at 125 runs (emulator crash).",
    2: "3 tasks, 1 run each. After fixing bugs in the app and in the test grading.",
    3: "5 tasks, 1 run each. New: the plan picks the right app first.",
    4: "Same 5 tasks. New: removed a check that ended runs too early.",
}


def outcome_counts(rows, key):
    cats = sorted({key(r) for r in rows}, key=lambda c: (MODELS + [c]).index(c) if c in MODELS else 99)
    counts = [[sum(1 for r in rows if key(r) == c and r["outcome_class"] == p) for p, _ in OUT_PARTS] for c in cats]
    return cats, counts


def chart(title, svg_html, caption, leg=None):
    return (f'<div class="chart"><div class="t">{esc(title)}</div>{leg or ""}{svg_html}'
            f'<div class="c">{caption}</div></div>')


def meta(n):
    return f'<p class="muted">{META[n]}</p>'


def cell(r):
    if r is None:
        return '<td class="cell muted">not run</td>'
    if r["outcome_class"].startswith("Harness"):
        return '<td class="cell harn">harness error</td>'
    if r["pass"] == "1":
        return '<td class="cell pass">&#10003; pass</td>'
    lab = "done too early" if r["outcome_class"] == "Said done too early" else "loop"
    return f'<td class="cell fail">&#10007; {lab}</td>'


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
    g1 = grouped_bars(groups, SERIES, vals, 50, "Pass rate (% of runs)", height=215, fmt=lambda v: f"{v:.0f}%")
    cats = [f"Round {n}\n{len(ROUNDS[n])} runs" for n in (1, 2, 3, 4)]
    counts = [[sum(1 for r in ROUNDS[n] if r["outcome_class"] == p) for p, _ in OUT_PARTS] for n in (1, 2, 3, 4)]
    g2 = outcome_bars(cats, OUT_PARTS, counts, height=215)
    return g1, g2


def speed_table():
    out = '<table><tr><th>Model</th><th class="c">Seconds per step</th><th class="c">Memory used</th><th class="c">Model file</th></tr>'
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
<h1>UMIP7 benchmark results</h1>
<div class="sub">3 small AI models, running inside the phone, offline. A run passes only if the phone really shows the result.</div>

<table>
<tr><th>Round</th><th>Setup</th><th class="c">Passed</th></tr>
<tr><td><b>1</b></td><td>15 tasks &times; 3 runs</td><td class="c">{tot[1][0]} / {tot[1][1]}</td></tr>
<tr><td><b>2</b></td><td>3 tasks, after bug fixes</td><td class="c">{tot[2][0]} / {tot[2][1]}</td></tr>
<tr><td><b>3</b></td><td>5 tasks, plan picks the app</td><td class="c">{tot[3][0]} / {tot[3][1]}</td></tr>
<tr><td><b>4</b></td><td>5 tasks, better check</td><td class="c">{tot[4][0]} / {tot[4][1]}</td></tr>
</table>

{chart("Pass rate per model, rounds 1 to 4", g1, "Rounds use different task sets. Rounds 3 and 4 use the same 5 tasks.", legend(SERIES))}
{chart("How runs ended, rounds 1 to 4", g2[0], "Number of runs. Harness errors were test problems, not model results.", legend(g2[1]))}

<h2>Speed and memory</h2>
{speed_table()}
"""
    for n in (1, 2, 3, 4):
        rows = ROUNDS[n]
        cats, counts = outcome_counts(rows, lambda r: r["m"])
        body += f'<div class="round"><h2>Round {n}</h2>{meta(n)}'
        body += round1_table() if n == 1 else task_table(n)
        ob, shown = outcome_bars(cats, OUT_PARTS, counts, height=220)
        body += chart(f"Round {n}: how runs ended, per model", ob, f"Round {n}. Number of runs.", legend(shown))
        body += "</div>"

    body += """
<div class="round"><h2>What happened</h2>
<table>
<tr><th>Round</th><th>Key events</th></tr>
<tr><td><b>1</b></td><td>Qwen said "done" too early every time. LFM and MiniCPM looped.<br>
Later we found bugs: one model was set up wrong, and one test could never pass.</td></tr>
<tr><td><b>2</b></td><td>First clean pass: Qwen opened Settings in 1 step.<br>No model could do the multi-step tasks.</td></tr>
<tr><td><b>3</b></td><td>The plan picked the right app (Qwen 5 of 5).<br>4 passes, but a check ended some runs too early.</td></tr>
<tr><td><b>4</b></td><td>MiniCPM opened Settings in 1 step (31 s).<br>Qwen still said "done" too early on harder tasks.</td></tr>
</table>

<h2>What we changed</h2>
<table>
<tr><th>Before round</th><th>Change</th><th>Why</th></tr>
<tr><td class="c"><b>2</b></td><td>Fixed the prompt format for each model</td><td>One model was half-broken</td></tr>
<tr><td class="c"><b>2</b></td><td>Block moves that do nothing</td><td>It repeated the same move</td></tr>
<tr><td class="c"><b>2</b></td><td>Smarter "is it done?" check</td><td>Yes/no answers were random</td></tr>
<tr><td class="c"><b>2</b></td><td>Fixed test grading</td><td>Some tasks could never pass</td></tr>
<tr><td class="c"><b>3</b></td><td>Plan picks the app first</td><td>It started in the wrong place</td></tr>
<tr><td class="c"><b>4</b></td><td>Removed an early check</td><td>It ended runs too early</td></tr>
</table>
<p class="small muted">No task is hard-coded. Every change is general.</p>
</div>
"""
    write_and_print("4-UMIP7-benchmark-results", page("UMIP7 benchmark results", body, CSS))


if __name__ == "__main__":
    build()
