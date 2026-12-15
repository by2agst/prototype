#!/usr/bin/env bash
# Starts Nura Quran Lab. Usage: ./start.sh      (PORT=5181 ./start.sh to use another port)
set -euo pipefail
cd "$(dirname "$0")"

command -v node >/dev/null || { echo "Node.js is not installed. Install the LTS version from https://nodejs.org (18 or newer), then run this again."; exit 1; }
major=$(node -p "process.versions.node.split('.')[0]")
[ "$major" -ge 18 ] || { echo "Node $major is too old. Install Node 18 or newer."; exit 1; }

if [ ! -f .env ]; then
  cp env.example .env
  echo "Created .env from env.example. No API keys yet, so the AI judges are off."
  echo "To add keys: open -e .env (macOS) or edit .env in a text editor (Finder hides it: Cmd+Shift+. shows it), then restart."
fi

echo "Open http://localhost:${PORT:-5180}   (Ctrl+C to stop)"
# Node 20.6+ reads .env itself; older Node gets it through the shell. Keys in .env must not contain spaces.
if node --help | grep -q -- '--env-file'; then
  exec node --env-file=.env server.mjs
else
  set -a; . ./.env; set +a
  exec node server.mjs
fi
