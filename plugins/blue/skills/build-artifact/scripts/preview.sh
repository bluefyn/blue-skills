#!/usr/bin/env bash
# Writes a temporary, previewable copy of an artifact page under the repo's gitignored tmp/.
#
#   bash ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/preview.sh <page.html>   # prints a file:// URL
#   bash ${CLAUDE_PLUGIN_ROOT}/skills/build-artifact/scripts/preview.sh --clean       # removes the copy
#
# The artifact publisher wraps the page in a doctype/head skeleton; this adds a minimal one so the
# local copy renders the same way. Open the URL in the built-in browser pane and take one look.
set -euo pipefail

REPO="$(git rev-parse --show-toplevel)"
OUT="$REPO/tmp/artifact-preview.html"

if [ "${1:-}" = "--clean" ]; then
  rm -f "$OUT"
  rmdir "$REPO/tmp" 2>/dev/null || true
  echo "removed $OUT"
  exit 0
fi

PAGE="${1:?usage: preview.sh <page.html> | --clean}"

if ! git -C "$REPO" check-ignore -q tmp/artifact-preview.html; then
  echo "tmp/ is not gitignored in this repo; refusing to write a preview copy there." >&2
  exit 1
fi

mkdir -p "$REPO/tmp"
{
  printf '<!doctype html><html><head><meta charset="utf-8">'
  printf '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
  cat "$PAGE"
} > "$OUT"
echo "file://$OUT"
