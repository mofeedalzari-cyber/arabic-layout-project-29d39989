#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
command -v bun >/dev/null || { echo 'ثبّت Bun أولًا' >&2; exit 2; }
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(2)'
python3 -c 'import sys; assert sys.version_info >= (3,10)'
cd "$ROOT"
bun install --frozen-lockfile
