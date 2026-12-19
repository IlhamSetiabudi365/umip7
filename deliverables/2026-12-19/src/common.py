"""Shared pieces for the 19 December 2026 deliverables: styles, SVG helpers, benchmark data, PDF printing."""
import csv
import html
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
ROOT = os.path.abspath(os.path.join(OUT, "..", ".."))
CHROME = "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe"

# Validated categorical slots 1-3 (dataviz reference palette, light mode), one per model.
MODEL_COLORS = {"Qwen3.5-0.8B": "#257de0", "LFM2.5-1.2B": "#f47230", "MiniCPM5-1B": "#00b894"}
MODELS = list(MODEL_COLORS)
# Run outcomes are states, so they use the status palette, always with a text label.
OUTCOME_COLORS = {"Pass": "#0aac23", "Said done too early": "#dc3c3d", "Loop / step limit": "#fbb315",
                  "Harness error (not a model result)": "#a3a3a3"}

TASKS = {
    "L1-1": "Open the Settings app", "L1-2": "Open the Clock app", "L1-3": "Open the Contacts app",
    "L1-4": "Open the Files app", "L1-5": "Open Clock, go to the Stopwatch tab",
    "L2-1": "Turn on dark theme", "L2-2": "Screen timeout to 10 minutes", "L2-3": "Turn on adaptive brightness",
    "L2-4": "Open Clock and start the stopwatch", "L2-5": "Turn on Do Not Disturb",
    "L3-1": "New contact Alex Rivera, 5550142", "L3-2": "Alarm for 6:45 AM in Clock",
    "L3-3": "Dark theme + timeout 10 min", "L3-4": "Adaptive brightness + Do Not Disturb",
    "L3-5": "New contact Sam Lee, email",
}


def short_model(name):
    for m in MODELS:
        if name.startswith(m.split("-")[0]):
            return m
    return name


def load_round(n):
    p = {1: "benchmark-results.csv"}.get(n, f"benchmark-round{n}.csv")
    with open(os.path.join(ROOT, "knowledge/study/agent", p)) as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["m"] = short_model(r["model"])
        ft = r["failure_type"]
        r["outcome_class"] = ("Pass" if r["pass"] == "1" else
                              "Harness error (not a model result)" if ft.startswith("harness") else
                              "Said done too early" if ft == "done too early" else "Loop / step limit")
    return rows


def esc(s):
    return html.escape(str(s))


BASE_CSS = """
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: 'Segoe UI', Inter, system-ui, -apple-system, Arial, sans-serif; color: #191919;
       font-size: 10.5pt; line-height: 1.42; }
h1 { font-size: 21pt; line-height: 1.15; margin: 0 0 4px; letter-spacing: -0.3px; }
h2 { font-size: 13pt; margin: 16px 0 6px; color: #191919; border-bottom: 1.5px solid #e4e4e4; padding-bottom: 3px; }
h3 { font-size: 11pt; margin: 10px 0 4px; }
p { margin: 4px 0 7px; }
ul, ol { margin: 4px 0 8px; padding-left: 18px; }
li { margin: 2px 0; }
.sub { color: #666; font-size: 10pt; margin-bottom: 10px; }
.muted { color: #666; }
.small { font-size: 9pt; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; font-size: 9.3pt; }
th, td { border-bottom: 1px solid #e4e4e4; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f5f5f5; font-weight: 600; border-bottom: 1.5px solid #cfcfcf; }
td.c, th.c { text-align: center; }
.pass { color: #087a1a; font-weight: 600; }
.fail { color: #b3261e; }
.harn { color: #777; font-style: italic; }
.box { border: 1px solid #e0e0e0; border-radius: 8px; padding: 8px 11px; margin: 7px 0; background: #fafafa; }
.callout { border-left: 4px solid #257de0; background: #f1f6fd; padding: 7px 11px; margin: 8px 0; border-radius: 0 6px 6px 0; }
.warn { border-left-color: #dc3c3d; background: #fdf2f2; }
.ok { border-left-color: #0aac23; background: #f0faf2; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.tag { display: inline-block; font-size: 8.5pt; padding: 1px 7px; border-radius: 10px; background: #eef2f7; color: #333; margin-right: 4px; }
.pagebreak { break-before: page; }
tr, .box, .callout, li { break-inside: avoid; }
h2, h3 { break-after: avoid; }
.legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 9pt; margin: 2px 0 4px; }
.legend span i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
.foot { color: #888; font-size: 8.5pt; margin-top: 8px; }
code { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 9pt; background: #f2f2f2; padding: 0 3px; border-radius: 3px; }
"""


def page(title, body, css="", size="A4", margin="14mm 15mm"):
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title>
<style>@page {{ size: {size}; margin: {margin}; }}{BASE_CSS}{css}</style></head><body>{body}</body></html>"""


def legend(items):
    return '<div class="legend">' + "".join(f'<span><i style="background:{c}"></i>{esc(k)}</span>' for k, c in items) + "</div>"


def write_and_print(name, html_text):
    src = os.path.join(HERE, name + ".html")
    with open(src, "w") as f:
        f.write(html_text)
    win_src = subprocess.check_output(["wslpath", "-w", src], text=True).strip().replace("\\", "/")
    win_pdf = subprocess.check_output(["wslpath", "-w", OUT], text=True).strip() + "\\" + name + ".pdf"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=4000",
                    f"--print-to-pdf={win_pdf}", "file:///" + win_src],
                   capture_output=True, text=True, timeout=120)
    out = os.path.join(OUT, name + ".pdf")
    print(name + ".pdf", os.path.getsize(out), "bytes")


# ---------------------------------------------------------------- SVG helpers
def svg(w, h, inner, extra=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="100%" '
            f'font-family="Segoe UI, Inter, Arial, sans-serif" {extra}>'
            '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            '<path d="M0,0 L10,5 L0,10 z" fill="#555"/></marker></defs>' + inner + "</svg>")


def text(x, y, s, size=12, weight=400, fill="#191919", anchor="start", italic=False):
    st = ' font-style="italic"' if italic else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'text-anchor="{anchor}"{st}>{esc(s)}</text>')


def box(x, y, w, h, title, lines=(), fill="#ffffff", stroke="#9aa5b1", title_fill="#191919", size=12, r=8, dash=False):
    d = ' stroke-dasharray="5 4"' if dash else ""
    out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="1.4"{d}/>'
    out += text(x + 10, y + 19, title, size=size, weight=600, fill=title_fill)
    for i, ln in enumerate(lines):
        out += text(x + 10, y + 19 + (i + 1) * (size + 3), ln, size=size - 1.5, fill="#333")
    return out


def arrow(x1, y1, x2, y2, label="", dx=0, dy=-5, color="#555", both=False, size=10.5):
    start = ' marker-start="url(#ah)"' if both else ""
    out = (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="1.6" '
           f'marker-end="url(#ah)"{start}/>')
    if label:
        out += text((x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, label, size=size, fill="#444", anchor="middle")
    return out


def path_arrow(d, label="", lx=0, ly=0, color="#555", size=10.5):
    out = f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.6" marker-end="url(#ah)"/>'
    if label:
        out += text(lx, ly, label, size=size, fill="#444", anchor="middle")
    return out


# ---------------------------------------------------------------- charts (static: PDF, so no hover layer)
def grouped_bars(groups, series, values, ymax, ylabel, width=640, height=260, fmt=lambda v: f"{v:g}", note=None, ticks=5):
    """Vertical grouped bar chart. groups: x categories; series: [(name, color)]; values[g][s] = number.
    One y axis, light gridlines, a value above every bar, category names below."""
    left, right, top, bottom = 50, 8, 18, 44
    pw, ph = width - left - right, height - top - bottom
    out = ""
    for i in range(ticks + 1):
        v = ymax * i / ticks
        y = top + ph - ph * i / ticks
        if i:
            out += f'<line x1="{left}" y1="{y:.1f}" x2="{left + pw}" y2="{y:.1f}" stroke="#ededed" stroke-width="1"/>'
        out += text(left - 8, y + 3.5, fmt(v), size=9.5, fill="#8a8a8a", anchor="end")
    out += f'<line x1="{left}" y1="{top + ph}" x2="{left + pw}" y2="{top + ph}" stroke="#c4c4c4" stroke-width="1"/>'
    out += (f'<text x="12" y="{top + ph / 2}" font-size="9.5" fill="#8a8a8a" text-anchor="middle" '
            f'transform="rotate(-90 12 {top + ph / 2})">{esc(ylabel)}</text>')
    gw = pw / len(groups)
    n = len(series)
    gap = 3
    bw = min(30, (gw * 0.7 - gap * (n - 1)) / n)
    for gi, g in enumerate(groups):
        gx = left + gi * gw + (gw - (bw * n + gap * (n - 1))) / 2
        for si, (sname, color) in enumerate(series):
            v = values[gi][si]
            if v is None:
                continue
            h = ph * v / ymax
            x = gx + si * (bw + gap)
            y = top + ph - h
            if h > 0.5:
                r = min(3, h, bw / 2)
                out += (f'<path d="M{x:.1f},{top + ph} L{x:.1f},{y + r:.1f} Q{x:.1f},{y:.1f} {x + r:.1f},{y:.1f} '
                        f'L{x + bw - r:.1f},{y:.1f} Q{x + bw:.1f},{y:.1f} {x + bw:.1f},{y + r:.1f} L{x + bw:.1f},{top + ph} Z" fill="{color}"/>')
            if v:
                out += text(x + bw / 2, y - 5, fmt(v), size=9.5, weight=600, fill="#333", anchor="middle")
        for li, ln in enumerate(g.split("\n")):
            out += text(left + gi * gw + gw / 2, top + ph + 17 + li * 13, ln, size=10 if li == 0 else 9,
                        fill="#333" if li == 0 else "#8a8a8a", anchor="middle", weight=600 if li == 0 else 400)
    if note:
        out += text(left + pw, height - 4, note, size=9, fill="#888", anchor="end", italic=True)
    return svg(width, height, out)


def outcome_bars(cats, parts, counts, width=640, height=240):
    """How runs ended, as a plain grouped bar chart (counts of runs). Outcomes that never happen in this chart
    are left out. Returns (svg, parts shown) so the caller can draw a matching legend."""
    keep = [i for i in range(len(parts)) if any(c[i] for c in counts)]
    shown = [parts[i] for i in keep]
    vals = [[c[i] for i in keep] for c in counts]
    top = max(max(v) for v in vals)
    ymax = 5 if top < 5 else 5 * (top // 5 + 1)
    return grouped_bars(cats, shown, vals, ymax, "Runs", width=width, height=height, fmt=lambda v: f"{v:.0f}"), shown


def stacked_bars(cats, parts, counts, width=640, height=230, unit="runs"):
    """Horizontal 100%-width stacked bars of counts. cats: rows; parts: [(name,color)]; counts[c][p]."""
    left, right, top = 120, 118, 8
    bh, gap = 26, 14
    pw = width - left - right
    out = ""
    for ci, c in enumerate(cats):
        y = top + ci * (bh + gap)
        total = sum(counts[ci])
        out += text(left - 8, y + bh / 2 + 4, c, size=11, weight=600, anchor="end")
        x = left
        for pi, (pname, color) in enumerate(parts):
            v = counts[ci][pi]
            if not v:
                continue
            w = pw * v / total
            out += f'<rect x="{x:.1f}" y="{y}" width="{max(w - 2, 1):.1f}" height="{bh}" rx="3" fill="{color}"/>'
            if w > 22:
                out += text(x + (w - 2) / 2, y + bh / 2 + 4, str(v), size=10.5, weight=600,
                            fill="#191919" if color in ("#fbb315", "#a3a3a3") else "#ffffff", anchor="middle")
            x += w
        npass = counts[ci][0]
        out += text(left + pw + 8, y + bh / 2 + 4, f"{total} {unit}, {npass} pass", size=10, fill="#666")
    h = top + len(cats) * (bh + gap)
    return svg(width, h, out)
