#!/usr/bin/env bash
# Records a demo and builds its video. Part of the /blue:record-demo kit.
# Usage: make-video.sh [out-dir]      run it from anywhere; it works on the demo folder it sits in
#   out-dir defaults to <repo>/tmp/demo-videos/<demo>/ and gets <demo>.mp4 and <demo>-poster.jpg
#   REUSE_FRAMES=1 skips the recording and builds again from the frames of the last run; it needs no server
#   DEMO_TRUST_SERVER=1 records even when the script can't tell which folder serves the port
# Needs macOS (swiftc and afconvert, both in the Xcode command line tools) and, to record, Google Chrome and
# Vite serving apps/web on port 4410 (DEMO_PORT overrides it).
set -euo pipefail

DEMO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAME="$(basename "$DEMO")"
ROOT="$(git -C "$DEMO" rev-parse --show-toplevel)"
OUT="${1:-$ROOT/tmp/demo-videos/$NAME}"
BUILD="$DEMO/.build"

# The kit folder is tracked: a demo runs from its own copy, where the build output is gitignored.
if [ ! -f "$DEMO/demo.tsx" ]; then
  echo "No demo.tsx next to this script. Create a demo with new-demo.sh and run its copy of make-video.sh." >&2
  exit 1
fi

PORT="${DEMO_PORT:-4410}"

# The server is only needed to record. A build from the frames of the last run never loads the page.
if [ "${REUSE_FRAMES:-}" != "1" ]; then
  # Vite may have been started a moment ago, so it gets 20 seconds to answer. Each try is cut off after two
  # seconds, or sooner when less time is left, so a server that accepts the connection and then says nothing
  # can't hold the script here.
  DEADLINE=$((SECONDS + 20))
  ANNOUNCED=0

  while true; do
    LEFT=$((DEADLINE - SECONDS))

    if [ "$LEFT" -le 0 ]; then
      echo "Nothing answers on http://localhost:$PORT. Start Vite first:" >&2
      echo "  cd $ROOT/apps/web && npx --no-install vite --port $PORT --strictPort" >&2
      exit 1
    fi

    if curl -s -o /dev/null --max-time "$((LEFT < 2 ? LEFT : 2))" "http://localhost:$PORT/"; then
      break
    fi

    if [ "$ANNOUNCED" -eq 0 ]; then
      echo "waiting for Vite on port $PORT"
      ANNOUNCED=1
    fi

    # A refused connection fails at once, so pause before the next try, but not past the deadline.
    if [ "$((DEADLINE - SECONDS))" -gt 0 ]; then
      sleep 1
    fi
  done

  # Something answering isn't enough: another checkout's Vite on this port would serve that checkout's files.
  SERVER_PID="$(lsof -nP -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -1 || true)"
  SERVER_DIR="$(lsof -a -p "${SERVER_PID:-0}" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' || true)"

  if [ -z "$SERVER_DIR" ]; then
    # A server that can't be identified may belong to another checkout, and the video would show that code.
    if [ "${DEMO_TRUST_SERVER:-}" != "1" ]; then
      echo "Can't tell which folder serves port $PORT, so it may not be this checkout." >&2
      echo "Check that it is Vite from $ROOT/apps/web, then run again with DEMO_TRUST_SERVER=1." >&2
      exit 1
    fi
  elif [ "$SERVER_DIR" != "$ROOT/apps/web" ]; then
    echo "Port $PORT is served from $SERVER_DIR, not from $ROOT/apps/web." >&2
    echo "Stop that server, or start Vite here on another port and pass DEMO_PORT." >&2
    exit 1
  fi
fi

mkdir -p "$OUT" "$BUILD"

# The encoder and the muxer are small Swift programs on AVFoundation, compiled once per demo folder.
for tool in encode-video mux-audio; do
  if [ ! -x "$BUILD/$tool" ] || [ "$DEMO/$tool.swift" -nt "$BUILD/$tool" ]; then
    echo "compiling $tool"
    swiftc -O -suppress-warnings "$DEMO/$tool.swift" -o "$BUILD/$tool"
  fi
done

if [ "${REUSE_FRAMES:-}" != "1" ]; then
  echo "recording"
  node "$DEMO/script.mjs" "$BUILD/frames"
fi

node "$DEMO/frames.cjs" cadence "$BUILD/frames"

# The video opens on the poster for this long, so Slack and players show it as the preview instead of the
# blank paper the title sting starts on. The sound and the level check start that much later too.
export POSTER_LEAD=0.5
# Kept in the build folder until the video is written, so a failed encode leaves no new poster next to an old video.
node "$DEMO/frames.cjs" poster "$BUILD/frames" "$BUILD/poster.jpg"

echo "encoding"
# The sound needs only the event log, so it is made while the encoder runs.
node "$DEMO/make-audio.mjs" "$BUILD/frames" "$BUILD/soundtrack.wav" &
AUDIO_PID=$!
# If the encoder fails, the sound job stops with it and can't write into the next run.
trap 'kill "$AUDIO_PID" 2>/dev/null || true; wait "$AUDIO_PID" 2>/dev/null || true' EXIT
"$BUILD/encode-video" "$BUILD/frames" "$BUILD/silent.mp4" "$BUILD/poster.jpg" "$POSTER_LEAD"
wait "$AUDIO_PID"
trap - EXIT
"$BUILD/mux-audio" "$BUILD/silent.mp4" "$BUILD/soundtrack.wav" "$OUT/$NAME.mp4"
cp "$BUILD/poster.jpg" "$OUT/$NAME-poster.jpg"
# AVAssetWriter can leave its scratch copy next to the file when it runs inside a sandbox.
rm -f "$OUT/$NAME.mp4".sb-*

# Read the sound back out of the finished file and measure it, so a clipped or silent track shows up here.
afconvert -f WAVE -d LEI16@48000 "$OUT/$NAME.mp4" "$BUILD/decoded.wav"
node "$DEMO/levels.cjs" "$BUILD/decoded.wav" "$BUILD/frames/frames.json"

echo "wrote $OUT/$NAME.mp4"
