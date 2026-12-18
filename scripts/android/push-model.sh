#!/usr/bin/env bash
# Copies a GGUF model into the app's private storage on the emulator (files/models/). Needs a debug build.
# Usage: bash scripts/android/push-model.sh models/Qwen3.5-0.8B-Q4_K_M.gguf
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/android/env.sh
model=${1:?Usage: push-model.sh models/<file>.gguf}
PKG=dev.umip7.agent
name=$(basename "$model")
"$ADB" wait-for-device
"$ADB" push "$(wslpath -w "$model")" "/data/local/tmp/$name"
"$ADB" shell "run-as $PKG sh -c 'mkdir -p files/models && cp /data/local/tmp/$name files/models/$name'"
"$ADB" shell rm "/data/local/tmp/$name"
"$ADB" shell "run-as $PKG ls -l files/models"
