// The two pieces of the repo's path triage that BLUE's scripts need: the risk tiers and which files are prose.
//
// The repo BLUE works on owns the rules (backend: scripts/pr-review/triage.mjs, which pr-triage and verify-all run).
// When the session's repo has that file, its exports are used as they are. Anywhere else, the fallback below
// applies the same rule for prose: Markdown, MDX, text and docs/, except under apps/ and libs/, where the app
// may load text at runtime.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FALLBACK_TIERS = Object.freeze(['minor', 'mid', 'critical']);
const PROSE = [/\.mdx?$/, /\.txt$/, /^docs\//];
const RUNTIME = [/^apps\//, /^libs\//];

function fallbackIsProseFile(file) {
  return PROSE.some((regexp) => regexp.test(file)) && !RUNTIME.some((regexp) => regexp.test(file));
}

async function repoTriage() {
  try {
    const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const file = join(root, 'scripts/pr-review/triage.mjs');

    return existsSync(file) ? await import(pathToFileURL(file).href) : null;
  } catch {
    return null;
  }
}

const repo = await repoTriage();

export const TIERS = repo?.TIERS ?? FALLBACK_TIERS;
export const isProseFile = repo?.isProseFile ?? fallbackIsProseFile;
