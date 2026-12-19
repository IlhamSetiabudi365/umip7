"""PDF 2: diagrams of the whole app + agent: how it gets onto the phone, how it lives there, how a run works."""
from common import arrow, box, page, path_arrow, svg, text, write_and_print

CSS = """
h1 { font-size: 18pt; }
.sub { margin-bottom: 4px; }
.panel { break-inside: avoid; }
.keys { font-size: 9pt; color: #555; margin-top: 4px; }
"""

BLUE, BLUE_BG = "#257de0", "#eef4fc"
GRAY_BG = "#f4f6f9"


def onto_phone():
    o = text(0, 18, "1   Getting it onto the phone", size=16, weight=700)
    items = [
        ("Build on the PC", ["Kotlin app + llama.cpp", "compiled with the NDK", "= one APK file (~16 MB)", "x86_64 for the emulator,", "arm64 for real phones"]),
        ("Install it (sideload)", ["adb install app.apk", "Not on Google Play:", "Play does not allow", "Accessibility agents"]),
        ("Turn on Accessibility", ["Settings > Accessibility", "> \"UMIP7 agent\": On", "This gives the app its", "eyes and hands"]),
        ("Copy in the model", ["One GGUF file, 0.5-0.7 GB", "into the app's private", "storage (files/models/)", "Swap model = pick a file"]),
        ("Ready, fully offline", ["No internet permission", "Open UMIP7, Load model,", "type a task, confirm", "the plan, watch it work"]),
    ]
    for i, (t, lines) in enumerate(items):
        x = i * 213
        o += box(x, 34, 186, 124, f"{i + 1}. {t}", lines, fill=BLUE_BG if i == 4 else "#ffffff",
                 stroke=BLUE if i == 4 else "#9aa5b1", size=12)
        if i < 4:
            o += arrow(x + 188, 96, x + 211, 96)
    return o


def lives():
    y0 = 190
    o = text(0, y0 + 18, "2   How it lives on the phone", size=16, weight=700)
    # phone
    o += f'<rect x="0" y="{y0 + 32}" width="800" height="418" rx="26" fill="{GRAY_BG}" stroke="#7b8794" stroke-width="2"/>'
    o += text(18, y0 + 56, "Android phone (the emulator for now)", size=12, weight=600, fill="#52606d")
    # app process
    ax, ay = 16, y0 + 66
    o += f'<rect x="{ax}" y="{ay}" width="574" height="372" rx="14" fill="{BLUE_BG}" stroke="{BLUE}" stroke-width="1.8"/>'
    o += text(ax + 12, ay + 20, "UMIP7 app: one ordinary app process", size=12.5, weight=700, fill="#0f2a4a")
    L, R, W = ax + 14, ax + 312, 248
    r1, r2, r3 = ay + 34, ay + 148, ay + 262
    o += box(L, r1, W, 96, "App screen (what you see)", ["Task box, model picker", "Plan, Confirm and run, Stop", "Live step log, 'Did it work?'"])
    o += box(R, r1, W, 96, "Agent loop (the conductor)", ["Plan > steps > done-check", "Safety rules, loop guard", "Step and time limits"], stroke=BLUE)
    o += box(L, r2, W, 100, "LLM engine (the brain)", ["llama.cpp in C++, via JNI", "Runs on the CPU, 4 threads", "Model in RAM: 0.9-1.4 GB", "Grammar: only valid moves"])
    o += box(R, r2, W, 100, "Accessibility service", ["Eyes: reads any app's screen", "as a tree of elements", "Hands: tap, type, scroll,", "back, home, open app"])
    o += box(L, r3, W, 96, "Private storage", ["files/models/  model files", "files/runs/  run logs (JSONL)", "Never leaves the phone"])
    o += box(R, r3, W, 96, "Overlay (on top of every app)", ["Status line, STOP button", "Allow / Deny for risky steps", "Pointer dot where it taps"])
    # arrows inside the app
    o += arrow(L + W + 2, r1 + 48, R - 2, r1 + 48, "task", dy=-7)
    o += arrow(R + 20, r1 + 98, L + W - 10, r2 - 2, "", both=True)
    o += text(L + W - 18, r2 - 7, "prompt / move", size=10.5, fill="#444", anchor="end")
    o += arrow(R + W / 2, r1 + 98, R + W / 2, r2 - 2, "read / act", dx=34, dy=4, both=True)
    o += arrow(L + W / 2, r2 + 102, L + W / 2, r3 - 2, "loads the model", dx=50, dy=4)
    o += arrow(R + W / 2, r2 + 102, R + W / 2, r3 - 2, "shows status", dx=42, dy=4)
    # other apps
    ox = 640
    o += box(ox, ay, 148, 372, "Other apps", [], fill="#ffffff")
    for i, a in enumerate(["Settings", "Clock", "Contacts", "Chrome", "Messages", "Maps", "YouTube", "... any app"]):
        o += f'<rect x="{ox + 12}" y="{ay + 34 + i * 38}" width="124" height="30" rx="6" fill="#f7f7f7" stroke="#cfd6de"/>'
        o += text(ox + 74, ay + 54 + i * 38, a, size=11.5, anchor="middle", fill="#333")
    o += arrow(R + W + 2, r2 + 50, ox - 2, r2 + 50, "taps, reads", dy=-8, both=True, size=9.5)
    # right side: you + offline
    o += box(830, y0 + 32, 230, 150, "You", ["Type the task", "Confirm the plan", "Allow or deny risky steps", "Press STOP any time", "Rate: did it really work?"], fill="#fff8ec", stroke="#d99a2b")
    o += arrow(828, y0 + 107, 802, y0 + 107)
    oy = y0 + 210
    o += f'<rect x="830" y="{oy}" width="230" height="240" rx="10" fill="#fdf2f2" stroke="#dc3c3d" stroke-width="1.4"/>'
    o += text(845, oy + 22, "No internet, by design", size=12.5, weight=700, fill="#9b1c1c")
    # crossed cloud
    cx, cy = 945, oy + 72
    o += (f'<path d="M{cx - 42},{cy + 18} a20,20 0 0,1 4,-38 a28,28 0 0,1 52,-8 a20,20 0 0,1 26,24 a16,16 0 0,1 -6,32 z" '
          f'fill="#ffffff" stroke="#9aa5b1" stroke-width="2"/>')
    o += f'<line x1="{cx - 52}" y1="{cy + 30}" x2="{cx + 52}" y2="{cy - 40}" stroke="#dc3c3d" stroke-width="4" stroke-linecap="round"/>'
    for i, ln in enumerate(["The app has no INTERNET", "permission at all", "Tests run in airplane mode", "Model, screens and logs", "stay on the phone"]):
        o += text(845, oy + 132 + i * 19, ln, size=11.5, fill="#333")
    return o


def run_flow():
    o = text(0, 18, "3   How a run works", size=16, weight=700)
    top = [("1. You type a task", ["\"Turn on dark theme\""]),
           ("2. Plan", ["Model writes one sentence", "and picks an installed app"]),
           ("3. You confirm", ["or press Stop"]),
           ("4. Agent opens that app", ["Wrong pick is not fatal:", "it can open another app"])]
    for i, (t, ls) in enumerate(top):
        x = i * 196
        o += box(x, 32, 176, 78, t, ls, fill="#fff8ec" if i in (0, 2) else "#ffffff",
                 stroke="#d99a2b" if i in (0, 2) else "#9aa5b1")
        if i < 3:
            o += arrow(x + 178, 71, x + 194, 71)
    # loop frame
    fx, fy, fw, fh = 0, 140, 770, 316
    o += f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" rx="16" fill="{BLUE_BG}" stroke="{BLUE}" stroke-width="1.8" stroke-dasharray="7 5"/>'
    o += text(16, fy + 24, "The step loop: one move at a time (at most 15 steps or 10 minutes)", size=13, weight=700, fill="#0f2a4a")
    o += path_arrow(f"M{3 * 196 + 88},112 L{3 * 196 + 88},{fy - 2}", "", 0, 0)
    bw, bh = 226, 96
    xs = [22, 272, 522]
    ra, rb = fy + 44, fy + 196
    row1 = [("a. Read the screen", ["Accessibility gives a", "numbered list of elements:", "label, type, on/off, field"]),
            ("b. Build the prompt", ["Task + last 6 steps", "+ the screen list", "(screen text = data only)"]),
            ("c. Model picks ONE move", ["tap, long press, type, scroll,", "back, home, open app, wait,", "ask you, or done"])]
    row2 = [("f. Loop guard", ["A move that changed nothing", "or was denied is blocked", "until the screen changes"]),
            ("e. Do the move", ["Pointer shows where,", "then wait until the", "screen stops changing"]),
            ("d. Safety check", ["Send, pay, delete, sign-in,", "confirm...: waits for your", "Allow on the overlay"])]
    for i, (t, ls) in enumerate(row1):
        o += box(xs[i], ra, bw, bh, t, ls)
    for i, (t, ls) in enumerate(row2):
        o += box(xs[i], rb, bw, bh, t, ls, stroke="#d99a2b" if i == 2 else "#9aa5b1")
    o += arrow(xs[0] + bw + 2, ra + 48, xs[1] - 2, ra + 48)
    o += arrow(xs[1] + bw + 2, ra + 48, xs[2] - 2, ra + 48)
    o += arrow(xs[2] + bw / 2, ra + bh + 2, xs[2] + bw / 2, rb - 2)
    o += arrow(xs[2] - 2, rb + 48, xs[1] + bw + 2, rb + 48)
    o += arrow(xs[1] - 2, rb + 48, xs[0] + bw + 2, rb + 48)
    o += arrow(xs[0] + bw / 2, rb - 2, xs[0] + bw / 2, ra + bh + 2, "next step", dx=36, dy=4)
    o += text(xs[2] + bw / 2 - 10, ra + bh + 26, "grammar: only elements and", size=10, fill="#444", anchor="end")
    o += text(xs[2] + bw / 2 - 10, ra + bh + 39, "installed apps that exist", size=10, fill="#444", anchor="end")
    # done branch
    dy0 = fy + fh + 24
    o += box(0, dy0, 236, 98, "Model says \"done\"", ["Offered only after a move", "has changed the screen"], fill="#ffffff")
    o += arrow(118, fy + fh + 2, 118, dy0 - 2)
    o += text(126, dy0 - 8, "move = done", size=10.5, fill="#444")
    o += box(270, dy0, 270, 98, "Done-check (a second opinion)", ["\"Is the task complete?\"", "MiniCPM thinks first; others", "write Goal / Now / Answer"], stroke=BLUE)
    o += arrow(238, dy0 + 49, 268, dy0 + 49)
    o += box(574, dy0, 196, 98, "Finished", ["Result shown to you", "Run log saved", "You rate: did it work?"], fill="#f0faf2", stroke="#0aac23")
    o += arrow(542, dy0 + 49, 572, dy0 + 49, "yes", dy=-6)
    o += arrow(405, dy0 - 2, 405, fy + fh + 2)
    o += text(413, dy0 - 8, "no: keep working (after 2 rejections the model's done is accepted)", size=10.5, fill="#444")
    # right column: example
    ex = 800
    o += f'<rect x="{ex}" y="32" width="260" height="248" rx="10" fill="#1e2430"/>'
    o += text(ex + 12, 54, "What the model reads (shortened)", size=11.5, weight=600, fill="#cfe3ff")
    code = ["Task: Turn on dark theme", "", "Previous steps:", "1. Open Settings -> done", "",
            "Current screen: Settings", "9. Modes \"Do Not Disturb...\"", "10. \"Display & touch", "     Dark theme, font size\"",
            "11. \"Wallpaper & style\"", "", "Choose the ONE next move"]
    for i, ln in enumerate(code):
        o += f'<text x="{ex + 12}" y="{76 + i * 16}" font-size="10.5" fill="#e6e6e6" font-family="Consolas, monospace">{ln.replace("&", "&amp;").replace(chr(34), "&quot;")}</text>'
    o += f'<rect x="{ex}" y="296" width="260" height="62" rx="10" fill="#1e2430"/>'
    o += text(ex + 12, 318, "What it answers", size=11.5, weight=600, fill="#cfe3ff")
    o += f'<text x="{ex + 12}" y="342" font-size="11" fill="#9be3a8" font-family="Consolas, monospace">{{"action":"tap","element":10}}</text>'
    o += box(ex, 376, 260, 120, "Stops early when", ["15 steps or 10 minutes pass", "you press STOP (always on top)", "the model gives 3 invalid", "answers in a row"], fill="#ffffff")
    o += box(ex, 512, 260, 70, "Every step is logged", ["prompt, screen, move, result", "= training data for later"], fill="#ffffff")
    return o


def build():
    p1 = (f'<h1>UMIP7: the app and the agent</h1><div class="sub">How it gets onto the phone, how it lives there, and how a run works. '
          f'Fully on the phone, fully offline. State on 19 December 2026.</div>'
          f'<div class="panel">{svg(1060, 650, onto_phone() + lives())}</div>')
    p2 = (f'<div class="pagebreak"></div><h1>UMIP7: how a run works</h1>'
          f'<div class="sub">From one typed sentence to a finished task. Nothing in this loop knows about any specific task: '
          f'the same general moves are used for everything.</div>'
          f'<div class="panel">{svg(1060, 600, run_flow())}</div>'
          f'<div class="keys">Orange boxes = you are involved. Blue = the agent\'s own parts. The grammar is rebuilt every step from '
          f'what is on screen, so the model can only name elements and apps that really exist.</div>')
    write_and_print("2-UMIP7-architecture-diagram", page("UMIP7 architecture", p1 + p2, CSS, size="A4 landscape", margin="10mm 12mm"))


if __name__ == "__main__":
    build()
