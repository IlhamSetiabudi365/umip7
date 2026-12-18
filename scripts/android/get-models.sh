#!/usr/bin/env bash
# Downloads the candidate edge models into models/ (git-ignored) and checks their SHA-256.
# Usage: bash scripts/android/get-models.sh [qwen|lfm|minicpm|all]   (default: qwen)
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p models
want=${1:-qwen}

get() { # name url sha256
  local file="models/$1" url=$2 sum=$3
  if [ -f "$file" ] && { [ -z "$sum" ] || echo "$sum  $file" | sha256sum -c --status; }; then echo "OK        $1"; return; fi
  echo "Download  $1"
  curl -fL --retry 3 -o "$file.part" "$url"
  if [ -n "$sum" ]; then
    echo "$sum  $file.part" | sha256sum -c --status || { rm -f "$file.part"; echo "Checksum mismatch: $1" >&2; exit 1; }
  else
    echo "No published checksum pinned for $1 yet. SHA-256: $(sha256sum "$file.part" | cut -d' ' -f1)"
  fi
  mv "$file.part" "$file"
}

# Qwen3.5-0.8B, Apache-2.0. Checksum as published on the Hugging Face file page.
[[ $want == qwen || $want == all ]] && get Qwen3.5-0.8B-Q4_K_M.gguf \
  https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf \
  bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517
# LFM2.5-1.2B-Instruct, LFM Open License v1.0 (check its terms before commercial use).
[[ $want == lfm || $want == all ]] && get LFM2.5-1.2B-Instruct-Q4_K_M.gguf \
  https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/main/LFM2.5-1.2B-Instruct-Q4_K_M.gguf \
  b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5
# MiniCPM5-1B, Apache-2.0.
[[ $want == minicpm || $want == all ]] && get MiniCPM5-1B-Q4_K_M.gguf \
  https://huggingface.co/openbmb/MiniCPM5-1B-GGUF/resolve/main/MiniCPM5-1B-Q4_K_M.gguf \
  81b64d05a23b17b34c475f42b3e72fbde62d4b92cc34541f7a8031d0752deafa
echo "Models are in $(pwd)/models"
