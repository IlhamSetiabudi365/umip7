#!/usr/bin/env bash
# Packs the official llama.cpp Linux x86_64 build so that it runs inside the x86_64 Android emulator.
# Android has no glibc, so the needed Linux libraries and their loader are copied next to the program.
# Run from WSL or Linux. Usage: pack-runtime.sh <llama-ubuntu-x64.tar.gz> <output folder>
set -euo pipefail
archive=$1; out=$2
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
tar xzf "$archive" -C "$work"
src=$(dirname "$(find "$work" -name llama-server -type f | head -1)")
mkdir -p "$out"; rm -f "$out"/*
keep=(llama-server libllama-server-impl.so llama-bench libllama-bench-impl.so)
# CPU variants that a desktop emulator can report. llama.cpp picks the best one when it starts.
for v in x64 sse42 haswell alderlake skylakex zen4; do keep+=("libggml-cpu-$v.so"); done
for f in "${keep[@]}"; do cp -L "$src/$f" "$out/"; done
# Shared libraries of the build and of the system, under the exact names the program asks for.
LD_LIBRARY_PATH="$src" ldd "${keep[@]/#/$src/}" 2>/dev/null \
  | sed -nE 's/^\s*(\S+) => (\/\S+) .*/\1 \2/p' | sort -u \
  | while read -r name path; do [ -e "$out/$(basename "$name")" ] || cp -L "$path" "$out/$(basename "$name")"; done
cp -L /lib64/ld-linux-x86-64.so.2 "$out/"
cp "$src"/LICENSE* "$out/" 2>/dev/null || true
ls -1 "$out"
