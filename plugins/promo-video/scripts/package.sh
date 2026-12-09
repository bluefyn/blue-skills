#!/bin/sh
# The plugin as one zip for the Claude app: Customize → Plugins → Add → Upload plugin.
#   npm run package   →   <blue-skills>/releases/promo-video-<version>.zip
set -e
cd "$(dirname "$0")/.."
version=$(node -p 'require("./.claude-plugin/plugin.json").version')
out="$(cd ../.. && pwd)/releases/promo-video-$version.zip"
mkdir -p "$(dirname "$out")"
rm -f "$out"
[ -f dist/mcp.mjs ] || { echo "dist/ is missing: npm run build" >&2; exit 1; }
zip -qr "$out" . -x 'node_modules/*' '*.DS_Store' 'out/*'
echo "$out: $(du -h "$out" | cut -f1), $(unzip -l "$out" | tail -1 | awk '{print $2}') files"
