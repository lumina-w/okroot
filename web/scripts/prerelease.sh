#!/usr/bin/env bash
# Pre-release gate. Runs the same checks as the production workflow,
# plus a bundle-size sanity check.
#
# Usage:  pnpm prerelease

set -euo pipefail

cd "$(dirname "$0")/.."

bold()   { printf "\n\033[1m%s\033[0m\n" "$*"; }
green()  { printf "\033[0;32m%s\033[0m\n" "$*"; }
yellow() { printf "\033[0;33m%s\033[0m\n" "$*"; }
red()    { printf "\033[0;31m%s\033[0m\n" "$*"; }

bold "Type checking (src/)"
pnpm exec tsc --noEmit -p tsconfig.app.json
green "  ok"

bold "Linting (src/)"
pnpm exec eslint src --report-unused-disable-directives --max-warnings 0
green "  ok"

bold "Testing"
pnpm exec vitest run
green "  ok"

bold "Building"
pnpm exec vite build
green "  ok"

bold "Bundle size"
SIZE_BYTES=$(du -sb dist | cut -f1)
SIZE_HR=$(du -sh dist | cut -f1)
LIMIT_BYTES=$((1024 * 1024))   # 1 MiB
echo "  dist/: ${SIZE_HR} (${SIZE_BYTES} bytes)"
if [ "$SIZE_BYTES" -gt "$LIMIT_BYTES" ]; then
  yellow "  warning: dist/ exceeds 1 MiB"
fi

bold "All checks passed"
