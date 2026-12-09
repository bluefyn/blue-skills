// SessionStart hook: Claude Code hands hooks the plugin's settings as CLAUDE_PLUGIN_OPTION_<KEY>, but not the Bash tool.
// When the ElevenLabs key is set in the plugin's settings, keep a copy where the CLI reads it (mode 600).
import { existsSync, readFileSync } from "node:fs";

import { CREDENTIALS, saveElevenLabsKey } from "./env.mjs";

const fromPlugin = process.env.CLAUDE_PLUGIN_OPTION_ELEVENLABS_API_KEY?.trim();
const onDisk = existsSync(CREDENTIALS) ? readFileSync(CREDENTIALS, "utf8") : "";
if (fromPlugin && !onDisk.includes(`ELEVENLABS_API_KEY=${fromPlugin}\n`)) saveElevenLabsKey(fromPlugin);
