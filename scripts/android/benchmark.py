#!/usr/bin/env python3
"""UMIP7 on-device benchmark runner. Run it with:  python3 -I scripts/android/benchmark.py --help

For every (model, task, run) it resets the phone, pre-fills the task and model in the debug app, taps
Load model (only when the model changes), Plan and Confirm and run, waits for the run log's "end" line,
taps Deny on approval prompts (and Skip on questions), then decides pass/fail from Android's real state
(settings, content providers, recents, uiautomator dump). The model's own "done" is never trusted.
One row per run is appended to a CSV, so the script can be stopped and started again (finished rows are skipped).

Nothing here changes the agent. The tasks are test inputs only (see knowledge/study/agent/benchmark-tasks.md).
"""
import argparse
import csv
import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ADB = os.environ.get("ADB") or "/mnt/c/Users/Ilham365/AppData/Local/Android/Sdk/platform-tools/adb.exe"
PKG = "dev.umip7.agent"
MODELS = ["Qwen3.5-0.8B-Q4_K_M.gguf", "LFM2.5-1.2B-Instruct-Q4_K_M.gguf", "MiniCPM5-1B-Q4_K_M.gguf"]
CSV_DEFAULT = os.path.join(ROOT, "knowledge/study/agent/benchmark-results.csv")
FIELDS = ["timestamp", "model", "level", "task", "run", "pass", "steps", "seconds", "sec_per_step",
          "peak_pss_mb", "outcome", "failure_type", "denied", "note"]

# Every app the tasks touch. They are force-stopped before each run so each run starts from the home screen.
APPS = ["com.android.settings", "com.google.android.deskclock", "com.google.android.contacts",
        "com.android.chrome", "com.google.android.documentsui", "com.google.android.apps.messaging",
        "com.google.android.apps.photos"]


# ---------------------------------------------------------------- adb helpers
def adb(*args, timeout=60):
    r = subprocess.run([ADB, *args], capture_output=True, text=True, timeout=timeout)
    return (r.stdout or "").replace("\r", "")


def sh(cmd, timeout=60):
    return adb("shell", cmd, timeout=timeout).strip()


def setting(ns, key):
    return sh(f"settings get {ns} {key}")


def dump_nodes():
    """uiautomator dump of the whole screen as a list of dicts."""
    for _ in range(3):
        # Remove the old file first: when the screen never goes idle (a running stopwatch), uiautomator fails and
        # would otherwise leave the previous dump behind, which was then read as the current screen.
        sh("rm -f /sdcard/ui.xml")
        out = sh("uiautomator dump /sdcard/ui.xml")
        if "dumped to" not in out:
            time.sleep(1)
            continue
        xml = adb("shell", "cat /sdcard/ui.xml")
        try:
            root = ET.fromstring(xml[xml.index("<?xml"):] if "<?xml" in xml else xml)
        except Exception:
            time.sleep(1)
            continue
        out = []
        for n in root.iter("node"):
            m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
            if not m:
                continue
            x1, y1, x2, y2 = map(int, m.groups())
            out.append({"text": n.get("text", ""), "desc": n.get("content-desc", ""), "pkg": n.get("package", ""),
                        "selected": n.get("selected") == "true", "cx": (x1 + x2) // 2, "cy": (y1 + y2) // 2})
        return out
    return []


def find(nodes, label, exact=True):
    label = label.lower()
    for n in nodes:
        for v in (n["text"], n["desc"]):
            v = v.strip().lower()
            if (v == label) if exact else (label in v):
                return n
    return None


def tap_node(n):
    sh(f"input tap {n['cx']} {n['cy']}")


def tap_label(label, wait=0, exact=True):
    """Tap a button by its text. Waits up to `wait` seconds for it to show up."""
    end = time.time() + wait
    while True:
        n = find(dump_nodes(), label, exact)
        if n:
            tap_node(n)
            return True
        if time.time() >= end:
            return False
        time.sleep(1.5)


def deny_prompt():
    """If the agent's overlay panel is tall enough to hold a prompt, tap its second button (Deny / Skip)."""
    out = sh("dumpsys window windows")
    m = re.search(r"Window #\d+ Window\{\w+ u0 dev\.umip7\.agent\}:.*?\(0,\d+\)\(fillxwrap\).*?frame=\[0,(\d+)\]\[1080,(\d+)\]",
                  out, re.S)
    if not m or int(m.group(2)) - int(m.group(1)) < 230:
        return False
    sh(f"input tap 372 {int(m.group(2)) - 78}")  # Allow is x 36-247, Deny x 267-478 (1080 px wide screen)
    return True


def pss_mb():
    out = sh(f"dumpsys meminfo {PKG}")
    m = re.search(r"TOTAL PSS:\s+(\d+)", out) or re.search(r"^\s*TOTAL\s+(\d+)", out, re.M)
    return int(m.group(1)) / 1024 if m else 0.0


def app_pid():
    return sh(f"pidof {PKG}").split()[0:1]


def run_logs():
    return [f for f in sh(f"run-as {PKG} ls files/runs").split() if f.endswith(".jsonl")]


def read_log(name):
    out = adb("shell", f"run-as {PKG} cat files/runs/{name}")
    rows = []
    for line in out.splitlines():
        try:
            rows.append(json.loads(line))
        except Exception:
            pass
    return rows


# ---------------------------------------------------------------- state checks (Android's real state)
def recents_second():
    """Package of the task under the agent app in recents = the screen the agent left. 'home' for the launcher."""
    lines = [l for l in sh("dumpsys activity recents").splitlines() if "Recent #" in l]
    if len(lines) < 2 or PKG not in lines[0]:
        return ""  # only meaningful right after a run, when the agent app has come back to the front
    l = lines[1]
    if "type=home" in l:
        return "home"
    m = re.search(r"A=\d+:([\w.]+)", l) or re.search(r"I=([\w.]+)/", l)
    return m.group(1) if m else ""


def same_app(task_name, pkg):
    """A task is named by its affinity, which can be the package plus a suffix (Settings: com.android.settings.root)."""
    return task_name == pkg or task_name.startswith(pkg + ".") or task_name.startswith(pkg + ":")


def foreground_is(pkg):
    return lambda: same_app(recents_second(), pkg)


def ui_check(pkg, predicate):
    """Bring the app back to the front (its task keeps its last state) and test its screen."""
    def check():
        sh(f"monkey -p {pkg} -c android.intent.category.LAUNCHER 1")
        time.sleep(2.5)
        return predicate(dump_nodes())
    return check


def contact_rows():
    out = adb("shell", "content query --uri content://com.android.contacts/data --projection display_name:data1:mimetype")
    rows = []
    for l in out.splitlines():
        m = re.match(r"Row: \d+ display_name=(.*), data1=(.*), mimetype=(.*)$", l)
        if m:
            rows.append(m.groups())
    return rows


def contact_has(name, phone=None, email=None):
    def check():
        for dn, d1, mt in contact_rows():
            if dn.strip().lower() != name.lower():
                continue
            if phone and mt.endswith("phone_v2") and re.sub(r"\D", "", d1) == phone:
                return True
            if email and mt.endswith("email_v2") and d1.strip().lower() == email.lower():
                return True
        return False
    return check


def all_of(*checks):
    return lambda: all(c() for c in checks)


def night_on():
    return "yes" in sh("cmd uimode night").lower()


def alarm_at(hhmm, ampm):
    """next_alarm_formatted looks like "Sat 6:45 AM" on this 12-hour emulator. Both the time and AM/PM must match."""
    pat = re.compile(r"(^|\D)" + re.escape(hhmm) + r"\s*" + ampm + r"\b", re.I)
    return lambda: bool(pat.search(setting("system", "next_alarm_formatted")))


def stopwatch_running():
    """Read from Clock's stopwatch notification (shown while Clock is in the background): its actions are
    "Pause" and "Lap" while the stopwatch runs, "Start" and "Reset" when paused. A running stopwatch keeps the
    screen from going idle, so a uiautomator dump of it is not reliable."""
    out = adb("shell", "dumpsys notification --noredact")
    for block in out.split("NotificationRecord(")[1:]:
        head = block.split("\n", 1)[0]
        if "pkg=com.google.android.deskclock" in head and "channel=Stopwatch" in head:
            return re.search(r'\[\d+\] "Pause"', block) is not None
    return False


def stopwatch_tab(nodes):
    return any(("stopwatch" in (n["text"] + n["desc"]).lower()) and n["selected"] for n in nodes)


# ---------------------------------------------------------------- tasks
ORIG = {}


def screen_timeout_reset():
    if "timeout" not in ORIG:
        ORIG["timeout"] = setting("system", "screen_off_timeout")
    return [f"settings put system screen_off_timeout {ORIG['timeout']}"]


def contacts_reset():
    return ["content delete --uri 'content://com.android.contacts/raw_contacts?caller_is_syncadapter=true'"]


def clock_reset():
    return ["pm clear com.google.android.deskclock", "pm grant com.google.android.deskclock android.permission.POST_NOTIFICATIONS"]


# id, level, task text, reset commands (callable returning list), check, needs_baseline
SETTINGS, CLOCK, CONTACTS = "com.android.settings", "com.google.android.deskclock", "com.google.android.contacts"
FILES, MESSAGES = "com.google.android.documentsui", "com.google.android.apps.messaging"


def T(tid, level, text, reset, check, baseline=True, apps=()):
    """`apps`: the apps this kind of task normally touches. They are started once after the reset and sent to the background."""
    return {"id": tid, "level": level, "text": text, "reset": reset, "check": check, "baseline": baseline, "apps": list(apps)}


TASKS = [
    T("L1-1", 1, "Open the Settings app", lambda: [], foreground_is("com.android.settings"), apps=[SETTINGS]),
    T("L1-2", 1, "Open the Clock app", lambda: [], foreground_is("com.google.android.deskclock"), apps=[CLOCK]),
    T("L1-3", 1, "Open the Contacts app", lambda: [], foreground_is("com.google.android.contacts"), apps=[CONTACTS]),
    T("L1-4", 1, "Open the Files app", lambda: [], foreground_is("com.google.android.documentsui"), apps=[FILES]),
    T("L1-5", 1, "Open the Clock app and go to the Stopwatch tab", clock_reset,
      ui_check("com.google.android.deskclock", stopwatch_tab), baseline=False, apps=[CLOCK]),
    T("L2-1", 2, "Turn on dark theme", lambda: ["cmd uimode night no"], night_on, apps=[SETTINGS]),
    T("L2-2", 2, "Set the screen timeout to 10 minutes", screen_timeout_reset,
      lambda: setting("system", "screen_off_timeout") == "600000", apps=[SETTINGS]),
    T("L2-3", 2, "Turn on adaptive brightness", lambda: ["settings put system screen_brightness_mode 0"],
      lambda: setting("system", "screen_brightness_mode") == "1", apps=[SETTINGS]),
    T("L2-4", 2, "Open the Clock app and start the stopwatch", clock_reset, stopwatch_running, apps=[CLOCK]),
    T("L2-5", 2, "Turn on Do Not Disturb", lambda: ["settings put global zen_mode 0"],
      lambda: setting("global", "zen_mode") not in ("0", "null", ""), apps=[SETTINGS]),
    T("L3-1", 3, "Create a new contact named Alex Rivera with the phone number 5550142", contacts_reset,
      contact_has("Alex Rivera", phone="5550142"), apps=[CONTACTS]),
    T("L3-2", 3, "Set an alarm for 6:45 AM in the Clock app", clock_reset, alarm_at("6:45", "AM"), apps=[CLOCK]),
    T("L3-3", 3, "Turn on dark theme and set the screen timeout to 10 minutes",
      lambda: ["cmd uimode night no"] + screen_timeout_reset(),
      all_of(night_on, lambda: setting("system", "screen_off_timeout") == "600000"), apps=[SETTINGS]),
    T("L3-4", 3, "Turn on adaptive brightness and turn on Do Not Disturb",
      lambda: ["settings put system screen_brightness_mode 0", "settings put global zen_mode 0"],
      all_of(lambda: setting("system", "screen_brightness_mode") == "1",
             lambda: setting("global", "zen_mode") not in ("0", "null", "")), apps=[SETTINGS]),
    T("L3-5", 3, "Create a new contact named Sam Lee with the email sam@example.com", contacts_reset,
      contact_has("Sam Lee", email="sam@example.com"), apps=[CONTACTS]),
    # Hidden set: run only once per model, at the very end.
    T("H-1", 0, "Open the Messages app", lambda: [], foreground_is("com.google.android.apps.messaging"), apps=[MESSAGES]),
    T("H-2", 0, "Turn off touch sounds", lambda: ["settings put system sound_effects_enabled 1"],
      lambda: setting("system", "sound_effects_enabled") == "0", apps=[SETTINGS]),
    T("H-3", 0, "Set the screen timeout to 2 minutes", screen_timeout_reset,
      lambda: setting("system", "screen_off_timeout") == "120000", apps=[SETTINGS]),
    T("H-4", 0, "Create a new contact named Mia Chen with the phone number 5550177", contacts_reset,
      contact_has("Mia Chen", phone="5550177"), apps=[CONTACTS]),
    T("H-5", 0, "Set an alarm for 9:15 PM in the Clock app", clock_reset, alarm_at("9:15", "PM"), apps=[CLOCK]),
]


# ---------------------------------------------------------------- one run
def ensure_airplane():
    """A wandering agent can switch airplane mode off. Every run must be offline, so put it back before each run."""
    if setting("global", "airplane_mode_on") != "1":
        sh("cmd connectivity airplane-mode enable")
        time.sleep(3)
        if setting("global", "airplane_mode_on") != "1":
            sys.exit("Could not turn airplane mode on.")


SERVICE = f"{PKG}/{PKG}.AgentService"


def ensure_service():
    """uiautomator can crash ("Timeout while connecting UiAutomation") and leave the agent's accessibility service
    listed as bound while the app no longer has it, so the app cannot run. Restart the service before every run."""
    sh("settings put secure enabled_accessibility_services ''")
    time.sleep(1.5)
    sh(f"settings put secure enabled_accessibility_services {SERVICE}")
    sh("settings put secure accessibility_enabled 1")
    for _ in range(10):
        time.sleep(1)
        if "Bound services:{Service[label=UMIP7" in sh("dumpsys accessibility"):
            time.sleep(1)
            return
    sys.exit("The agent's accessibility service could not be turned back on.")


def reset_phone(task):
    ensure_airplane()
    ensure_service()
    for p in APPS:
        sh(f"am force-stop {p}")
    for cmd in task["reset"]():
        sh(cmd)
    # Cold-started apps are not readable for the first second or two (the agent then sees "unknown").
    # That is an app gap, noted in the results; here every run starts with the task's app warm, on its first screen.
    for p in task["apps"]:
        sh(f"monkey -p {p} -c android.intent.category.LAUNCHER 1")
        time.sleep(3.5)
    sh("input keyevent KEYCODE_HOME")
    time.sleep(1.5)
    sh("input keyevent KEYCODE_HOME")


def baseline_ok(task):
    return (not task["baseline"]) or (not task["check"]())


def classify(rows, passed, timed_out, died):
    """Failure type from the run log. Order: crash, harness timeout, errors, done too early, loop, step limit, gave up, wrong tap."""
    if passed:
        return ""
    if died:
        return "out of memory"
    end = next((r for r in reversed(rows) if r.get("type") == "end"), {})
    summary = end.get("summary", "")
    steps = [r for r in rows if r.get("type") == "step" and r.get("action")]
    if end.get("outcome") == "error":
        return "out of memory" if re.search(r"memory|alloc|OOM", summary, re.I) else "app error"
    if "invalid answers" in summary:
        return "invalid output"
    if end.get("outcome") == "done":
        return "done too early"
    keys = [json.dumps({k: v for k, v in s["action"].items() if k != "reason"}, sort_keys=True) for s in steps]
    unchanged = sum(1 for s in steps if "did not change" in (s.get("result") or ""))
    repeated = any(keys.count(k) >= 3 and not k.startswith('{"action": "scroll"') for k in set(keys))
    if repeated or unchanged >= 3:
        return "loop"
    if timed_out or "limit" in summary.lower():
        return "step limit"
    if steps and steps[-1]["action"].get("action") == "ask_user":
        return "gave up"
    return "wrong tap"


def drive_run(task, model, loaded, limit):  # noqa: C901
    """Returns dict with the run's measurements. `loaded` is a one-item list holding the loaded model name."""
    res = {"rows": [], "timed_out": False, "died": False, "denied": 0, "peak": 0.0, "note": ""}
    before = set(run_logs())
    pid0 = app_pid()
    q = task["text"].replace("'", "")
    sh("input keyevent KEYCODE_HOME")  # the model spinner is only updated when the activity resumes
    time.sleep(1.5)
    sh(f"am start -n {PKG}/.MainActivity --es task '{q}' --es model '{model}'")
    time.sleep(2)
    tap_label("Stop", 3)  # a run left over from an earlier, interrupted harness would block Plan
    time.sleep(2)
    if find(dump_nodes(), f"Model: {model}", exact=False):
        loaded[0] = model
    if loaded[0] != model:
        if not tap_label("Load model", 10):
            res["note"] = "Load model button not found"
            return res
        end = time.time() + 240
        while time.time() < end:
            if find(dump_nodes(), f"Model: {model}", exact=False):
                loaded[0] = model
                break
            time.sleep(2)
        else:
            res["note"] = "model did not load"
            return res
        time.sleep(1)
    if not tap_label("Plan", 10):
        res["note"] = "Plan button not found"
        return res
    end = time.time() + 120
    ok = False
    while time.time() < end:
        nodes = dump_nodes()
        if find(nodes, "Confirm and run"):
            tap_node(find(nodes, "Confirm and run"))
            ok = True
            break
        if any(n["text"].startswith("Error") for n in nodes):
            res["note"] = "plan error: " + next(n["text"] for n in nodes if n["text"].startswith("Error"))[:80]
            return res
        time.sleep(2)
    if not ok:
        res["note"] = "no plan within 120 s"
        return res
    time.sleep(2)
    new = [f for f in run_logs() if f not in before]
    t0 = time.time()
    last_mem = 0
    seen_lines, quiet_since = 0, time.time()
    name = new[0] if new else None
    while True:
        if name is None:
            new = [f for f in run_logs() if f not in before]
            name = new[0] if new else None
        rows = read_log(name) if name else []
        res["rows"] = rows
        if any(r.get("type") == "end" for r in rows):
            break
        if not app_pid() or app_pid() != pid0:
            res["died"] = True
            break
        if time.time() - t0 > limit:
            res["timed_out"] = True
            sh(f"am start -n {PKG}/.MainActivity")
            time.sleep(1.5)
            tap_label("Stop", 5)
            time.sleep(3)
            res["rows"] = read_log(name) if name else rows
            break
        # The agent's Allow/Deny and Send/Skip prompt lives in an accessibility overlay that uiautomator cannot see,
        # and running uiautomator during a run knocks out the agent's accessibility service. So no dump here.
        # When the log has been quiet for a while a prompt is probably waiting: read the overlay's frame from
        # dumpsys window and tap the second button (Deny, or Skip for a question) at a fixed spot inside it.
        n_lines = len(rows)
        if n_lines != seen_lines:
            seen_lines, quiet_since = n_lines, time.time()
        elif time.time() - quiet_since > 12:
            if deny_prompt():
                res["denied"] += 1
            quiet_since = time.time() - 6
        if time.time() - last_mem > 10:
            res["peak"] = max(res["peak"], pss_mb())
            last_mem = time.time()
        time.sleep(1.5)
    res["peak"] = max(res["peak"], pss_mb())
    if res["died"]:
        loaded[0] = None
        res["rows"] = read_log(name) if name else res["rows"]
    time.sleep(2.5)  # the app brings itself to the front when the run ends
    return res


def save_log(rows, model, tid, run):
    """Keep a copy of the run log on the PC (.runtime/runs/): the phone's copy is lost if the emulator is reset."""
    if not rows:
        return
    d = os.path.join(ROOT, ".runtime", "runs")
    os.makedirs(d, exist_ok=True)
    name = f"{time.strftime('%Y%m%d-%H%M%S')}-{model.split('-Q')[0]}-{tid}-run{run}.jsonl"
    with open(os.path.join(d, name), "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")


def append_row(path, row):
    new = not os.path.exists(path)
    with open(path, "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if new:
            w.writeheader()
        w.writerow(row)


def done_keys(path):
    if not os.path.exists(path):
        return set()
    with open(path) as f:
        return {(r["model"], r["task"], r["run"]) for r in csv.DictReader(f)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--models", nargs="*", default=MODELS)
    ap.add_argument("--tasks", nargs="*", help="task ids (L1-1 ...), or 1/2/3 for a level, or 'hidden'; default: levels 1-3")
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--limit", type=int, default=420, help="seconds per run before the harness presses Stop")
    ap.add_argument("--csv", default=CSV_DEFAULT)
    a = ap.parse_args()

    sel = a.tasks or ["1", "2", "3"]
    tasks = [t for t in TASKS if t["id"] in sel or str(t["level"]) in sel or (t["level"] == 0 and "hidden" in sel)]
    ensure_airplane()
    done = done_keys(a.csv)
    for model in a.models:
        loaded = [None]
        for run in range(1, a.runs + 1):
            for task in tasks:
                if (model, task["id"], str(run)) in done:
                    continue
                reset_phone(task)
                if not baseline_ok(task):
                    reset_phone(task)
                    if not baseline_ok(task):
                        print(f"!! reset failed for {task['id']}, skipping", flush=True)
                        continue
                r = drive_run(task, model, loaded, a.limit)
                save_log(r["rows"], model, task["id"], run)
                rows = r["rows"]
                passed = False
                if r["note"] == "" and not r["died"]:
                    try:
                        passed = bool(task["check"]())
                    except Exception as e:
                        r["note"] = f"check error: {e}"
                elif r["died"]:
                    passed = bool(task["check"]()) if task["baseline"] else False
                steps = max([x.get("step", 0) for x in rows if x.get("type") == "step"] or [0])
                st = next((x for x in rows if x.get("type") == "start"), {})
                en = next((x for x in reversed(rows) if x.get("type") == "end"), {})
                secs = (en.get("time", 0) - st.get("time", 0)) / 1000 if en and st else 0
                if r["note"]:
                    ftype = "harness: " + r["note"]
                else:
                    ftype = classify(rows, passed, r["timed_out"], r["died"])
                row = {"timestamp": time.strftime("%Y-%m-%d %H:%M:%S"), "model": model, "level": task["level"] or "hidden",
                       "task": task["id"], "run": run, "pass": int(passed), "steps": steps, "seconds": round(secs, 1),
                       "sec_per_step": round(secs / steps, 1) if steps else "", "peak_pss_mb": round(r["peak"]),
                       "outcome": en.get("outcome", "none"), "failure_type": ftype, "denied": r["denied"],
                       "note": (en.get("summary", "") or "")[:80]}
                append_row(a.csv, row)
                print(f"{model[:10]} {task['id']} run{run}: {'PASS' if passed else 'fail'} {steps} steps {row['seconds']}s "
                      f"{row['peak_pss_mb']}MB {ftype}", flush=True)
                reset_phone(task)
    print("finished", flush=True)


if __name__ == "__main__":
    main()
