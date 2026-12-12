## When something goes wrong

| Symptom | Cause and fix |
| --- | --- |
| `Nothing answers on http://localhost:4410` | Vite isn't running. Start it (step 5). Check `apps/web/tmp/vite-4410.log`. |
| `never mounted the stage, so demo.tsx did not load` | `demo.tsx` threw while loading. The lines under the message are the page's errors. A wrong import path is the usual cause. |
| A locator times out | The element isn't there under that name. Open the page, find its real role and name, or check that the previous step finished (a dialog still open, a request still pending). |
| A screen stays on its skeleton | `stubApi()` has no answer for a request. The run ends with the list (`2 API calls had no answer ...`). A stubbed call never reaches the network, so no browser tool shows it. |
| `Can't tell which folder serves port 4410` | `lsof` found no working directory for the server, so it may be another checkout's. Check that it is Vite from this checkout's `apps/web`, then run again with `DEMO_TRUST_SERVER=1`. |
| `Port 4410 is served from ...` | Another worktree's Vite owns the port and would serve its own files. Start Vite here on another port and pass `DEMO_PORT`. |
| Vite reports "could not be resolved" for a package | Stale `node_modules`. Run `pnpm install` at the root and in `apps/web`, then `pnpm nx reset`. |
| The lint hook rewrote an import in `demo.tsx` and the page broke | Import app code through `@/...` and UI through `@/components/ui`, never by a relative path into `libs/`. |
