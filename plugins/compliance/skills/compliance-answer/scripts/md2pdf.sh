#!/bin/bash
# Usage: md2pdf.sh <input.md> <output.pdf>
# Markdown (headings, tables, lists, bold, code) -> A4 PDF through headless Chrome.
set -euo pipefail
in="$1"; out="$2"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
python3 -I "$(dirname "$0")/md2html.py" "$in" "$tmp/page.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --no-pdf-header-footer --print-to-pdf="$out" "file://$tmp/page.html" 2>/dev/null
test -s "$out" && echo "wrote $out ($(du -k "$out" | cut -f1) KB)"
