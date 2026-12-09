// A one-time page on 127.0.0.1 where a person pastes their ElevenLabs key. The key goes from the browser straight to
// ~/.config/bluefyn-film/credentials (mode 600): it never passes through Claude, the chat, or a command line.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

import { CREDENTIALS, saveElevenLabsKey } from "./env.mjs";

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bluefyn film · ElevenLabs key</title>
<style>
  :root{color-scheme:light dark;--paper:#f5f5f5;--ink:#1c1919;--blue:#0035a6;--line:#d9d9d9}
  @media (prefers-color-scheme:dark){:root{--paper:#141313;--ink:#f5f5f5;--blue:#91cfff;--line:#333}}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--paper);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,sans-serif}
  main{width:min(440px,calc(100vw - 32px))}
  h1{font-size:20px;margin:0 0 4px} p{margin:0 0 16px;opacity:.75}
  input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;font:15px ui-monospace,monospace}
  button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:10px;background:var(--blue);color:var(--paper);font-weight:600;font-size:15px;cursor:pointer}
  code{font-size:13px}
</style></head><body><main>${body}</main></body></html>`;

const FORM = (token) => page(`<h1>ElevenLabs API key</h1>
<p>For Bluefyn films: narration, music and effects. Saved only on this computer, in <code>${CREDENTIALS}</code>, readable only by you.
Find it at elevenlabs.io → Developers → API keys.</p>
<form method="post" action="/${token}"><input name="key" type="password" autocomplete="off" autofocus required placeholder="sk_…">
<button>Save</button></form>`);

/** Checks a key against ElevenLabs; null when the network is unavailable. */
async function check(key) {
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(8000) });
    return r.status === 200 ? true : r.status === 401 ? false : null;
  } catch { return null; }
}

/**
 * Opens the page in the default browser. Resolves `done` with { ok, checked, reason } once a key is saved or after
 * `minutes` without one. The URL carries a random token; nothing else on the port answers.
 */
export async function askForKey({ minutes = 10, open = true } = {}) {
  const token = randomBytes(16).toString("hex");
  let finish;
  const done = new Promise((r) => (finish = r));
  const server = createServer((req, res) => {
    if (req.url !== `/${token}`) { res.writeHead(404).end(); return; }
    if (req.method === "GET") { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(FORM(token)); return; }
    if (req.method !== "POST") { res.writeHead(405).end(); return; }
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on("end", async () => {
      const key = new URLSearchParams(body).get("key")?.trim();
      if (!key) { res.writeHead(400, { "content-type": "text/html; charset=utf-8" }).end(FORM(token)); return; }
      const valid = await check(key);
      if (valid === false) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(`<h1>ElevenLabs refused that key</h1><p>Check it and paste it again.</p><a href="/${token}">Try again</a>`));
        return;
      }
      saveElevenLabsKey(key);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(`<h1>Saved</h1><p>${valid ? "ElevenLabs accepted the key. " : ""}You can close this tab and go back to Claude.</p>`));
      close({ ok: true, checked: valid === true });
    });
  });
  const timer = setTimeout(() => close({ ok: false, reason: `no key within ${minutes} minutes` }), minutes * 60_000);
  function close(result) { clearTimeout(timer); server.close(); finish(result); }
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/${token}`;
  if (open) {
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
    spawn(opener, [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  }
  return { url, done };
}
