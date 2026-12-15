#!/usr/bin/env bash
# Builds dist/nura-quran-lab-<date>.zip: the app without secrets (.env), recorded data (data/), git history or dev leftovers.
# Needs: zip, rsync (both ship with macOS and most Linux).
set -euo pipefail
cd "$(dirname "$0")"
root=$PWD
name=nura-quran-lab
out="dist/${name}-$(date +%Y%m%d).zip"

for tool in zip rsync; do command -v "$tool" >/dev/null || { echo "$tool is required."; exit 1; }; done

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir -p dist "$stage/$name"
rsync -a --exclude='.env' --exclude='data/' --exclude='dist/' --exclude='.git/' --exclude='node_modules/' --exclude='.DS_Store' --exclude='*.log' ./ "$stage/$name/"

# Safety net: never ship a key. Patterns: Google (AIza...), OpenAI-style (sk-...), 32-hex Azure keys.
if grep -rIlE 'AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|(^|[^0-9a-f])[0-9a-f]{32}([^0-9a-f]|$)' "$stage/$name" --exclude-dir=fonts; then
  echo "ABORT: a file above looks like it contains an API key. Remove it and run again."; exit 1
fi

rm -f "$root/$out"
(cd "$stage" && zip -qr "$root/$out" "$name")

# Verify the zip itself.
if unzip -l "$root/$out" | grep -E '(^|/)\.env$|/data/'; then echo "ABORT: secrets or data ended up in the zip."; rm -f "$root/$out"; exit 1; fi
echo "Created $out ($(du -h "$root/$out" | cut -f1), $(unzip -l "$root/$out" | tail -1 | awk '{print $2}') files)"
