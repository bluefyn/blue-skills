// Bundles src/ into dist/ (one file per entry, dependencies inside), so the plugin runs without node_modules.
//   npm run build
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });

const { metafile } = await build({
  metafile: true,
  entryPoints: ["src/cli.mjs", "src/mcp.mjs", "src/voiceover.mjs", "src/sound.mjs", "src/sync-key.mjs"],
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  minify: true,
  legalComments: "none",
  logLevel: "info",
  // Some dependencies are CommonJS and call require(); give the ESM bundle one.
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
import("node:fs").then(({ chmodSync }) => chmodSync("dist/cli.mjs", 0o755));

// The packages inside the bundles and their licences → dist/THIRD_PARTY.txt.
const pkgs = new Map();
for (const input of Object.keys(metafile.inputs)) {
  const m = input.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g);
  if (!m) continue;
  const dir = input.slice(0, input.lastIndexOf(m.at(-1)) + m.at(-1).length);
  if (pkgs.has(dir)) continue;
  try { const p = JSON.parse(readFileSync(`${dir}package.json`, "utf8")); pkgs.set(dir, `${p.name}@${p.version}  ${p.license ?? "see package"}`); } catch {}
}
writeFileSync("dist/THIRD_PARTY.txt", `Bundled into dist/ by scripts/build.mjs:\n\n${[...new Set(pkgs.values())].sort().join("\n")}\n`);
