#!/usr/bin/env bash
# Watchdog for a running benchmark: quietly checks that the emulator is alive, the runner is still running and
# results keep coming, and flags harness errors. Reports after every N finished runs (default 2) with a pass count.
# Exits 0 when the runner finishes normally, 1 as soon as there is a problem.
# Usage: bash scripts/android/watch-benchmark.sh knowledge/study/agent/benchmark-round3.csv [stall-minutes] [report-every]
set -uo pipefail
cd "$(dirname "$0")/../.."
source scripts/android/env.sh
csv=${1:?Usage: watch-benchmark.sh <results.csv> [stall-minutes]}
stall_min=${2:-12}
every=${3:-2}
name=$(basename "$csv")

rows() { [ -f "$csv" ] && echo $(( $(wc -l < "$csv") - 1 )) || echo 0; }
report() {
  [ -f "$csv" ] || { echo "no results yet"; return; }
  python3 -I - "$csv" <<'EOF'
import csv, sys
r = list(csv.DictReader(open(sys.argv[1])))
p = sum(x["pass"] == "1" for x in r)
print(f"passed {p} of {len(r)} runs so far")
EOF
}
problem() { echo "PROBLEM: $*"; report; exit 1; }

seen=$(rows)
last_change=$(date +%s)
reported=$seen
echo "watching $name (rows so far: $seen, report every $every runs, stall after ${stall_min} min without a new row)"
while true; do
  sleep 60
  runner_alive=$(pgrep -f "benchmark.py.*$name" > /dev/null && echo 1 || echo 0)
  n=$(rows)
  if [ "$n" -ge $(( reported + every )) ] || { [ "$runner_alive" = 0 ] && [ "$n" -gt "$reported" ]; }; then
    # Harness failures are rows where the runner never got the agent going: outcome "none" or a "harness:" type.
    if ! python3 -I - "$csv" "$reported" <<'EOF2'
import csv, sys, time
r = list(csv.DictReader(open(sys.argv[1])))[int(sys.argv[2]):]
bad = False
for x in r:
    ok = "PASS" if x["pass"] == "1" else f"fail ({x['failure_type']})"
    print(f"{time.strftime('%H:%M')} {x['model'].split('-Q')[0]} {x['task']}: {ok}, {x['steps']} steps, {x['seconds']}s")
    if x["outcome"] == "none" or x["failure_type"].startswith("harness"):
        print(f"HARNESS ERROR in {x['task']}: {x['failure_type']} {x['note']}")
        bad = True
sys.exit(1 if bad else 0)
EOF2
    then
      problem "the harness itself failed (see the line above)"
    fi
    reported=$n
    report
  fi
  # Quiet checks between reports.
  if [ "$n" -gt "$seen" ]; then seen=$n; last_change=$(date +%s); fi
  if [ "$runner_alive" = 0 ]; then
    echo "runner finished"; report; exit 0
  fi
  if ! "$ADB" devices 2>/dev/null | grep -q "emulator-5554[[:space:]]*device"; then
    problem "the emulator is gone (adb does not see emulator-5554)"
  fi
  if [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" != 1 ]; then
    problem "the emulator is not responding"
  fi
  if [ $(( $(date +%s) - last_change )) -gt $(( stall_min * 60 )) ]; then
    problem "no new result for ${stall_min} minutes: the run looks stuck"
  fi
done
