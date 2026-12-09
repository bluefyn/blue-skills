#!/bin/sh
# Runs a bundled script with whichever Node 20+ this computer has. The Claude app starts plugins with a short PATH,
# so look where Node is usually installed too.
for n in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" \
         $(ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -rV) \
         $(ls -d "$HOME"/.local/share/fnm/node-versions/*/installation/bin/node 2>/dev/null | sort -rV) \
         "$HOME/.asdf/shims/node" /usr/bin/node; do
  if [ -n "$n" ] && [ -x "$n" ] && "$n" -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; then
    exec "$n" "$@"
  fi
done
echo "bluefyn-film needs Node 20 or newer (https://nodejs.org, or: brew install node)." >&2
exit 127
