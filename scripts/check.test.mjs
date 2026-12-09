// The rules that keep blue-skills one coherent marketplace. `npm test` runs this with the plugins' own tests.
//
// - Every plugin folder is listed in marketplace.json, with the version its plugin.json has.
// - The `all` bundle depends on every other plugin, and scripts/install.sh offers every plugin.
// - A skill's folder and its `name` agree, and no two plugins share a skill name (Codex, Gemini CLI and Grok Build see one flat list).
// - Every Bluefyn deck comes from one engine: build-slides (blue) and build-deck (marketing) carry identical copies of
//   deck.py, and blue's copy of brand.py and its assets match the design skill's master files.
// - Coding stays apart from the rest: nothing in `blue` names a skill from marketing or compliance, and no
//   plugin reaches into another plugin's folder. Non-coding plugins may use `writing` (unslop, bro), and only that.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLUGINS = join(ROOT, 'plugins');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const marketplace = json(join(ROOT, '.claude-plugin/marketplace.json'));
const folders = readdirSync(PLUGINS).filter((name) => statSync(join(PLUGINS, name)).isDirectory());
const manifest = (name) => json(join(PLUGINS, name, '.claude-plugin/plugin.json'));

const NON_CODING = ['marketing', 'compliance'];
const TEXT = /\.(md|mjs|cjs|js|ts|tsx|json|sh|py|html|yaml|yml|txt)$/;

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : files(path);
    return TEXT.test(entry.name) ? [path] : [];
  });
}

function skills(plugin) {
  const dir = join(PLUGINS, plugin, 'skills');
  try {
    return readdirSync(dir).filter((name) => statSync(join(dir, name, 'SKILL.md')).isFile());
  } catch {
    return [];
  }
}

const frontmatterName = (path) => /^name:\s*(.+)$/m.exec(readFileSync(path, 'utf8').split('\n---')[0])?.[1].trim();

describe('the marketplace', () => {
  it('lists every plugin folder once, with the version in its plugin.json', () => {
    const listed = marketplace.plugins.map((plugin) => plugin.name);

    assert.deepEqual([...listed].sort(), [...folders].sort());
    for (const entry of marketplace.plugins) {
      assert.equal(entry.source, `./plugins/${entry.name}`);
      assert.equal(entry.version, manifest(entry.name).version, `${entry.name}: marketplace.json and plugin.json versions differ`);
      assert.equal(manifest(entry.name).name, entry.name);
    }
  });

  it('has `all` depend on every other plugin', () => {
    const others = folders.filter((name) => name !== 'all').sort();

    assert.deepEqual([...manifest('all').dependencies].sort(), others);
  });

  it('has every plugin that uses unslop or bro depend on writing', () => {
    for (const plugin of folders.filter((name) => !['all', 'writing'].includes(name))) {
      const uses = files(join(PLUGINS, plugin)).some((path) => /\b(unslop|bro)\b/.test(readFileSync(path, 'utf8')));
      if (uses) assert.ok(manifest(plugin).dependencies?.includes('writing'), `${plugin} uses unslop or bro without depending on writing`);
    }
  });

  it('keeps every dependency inside this marketplace', () => {
    for (const plugin of folders) {
      for (const dependency of manifest(plugin).dependencies ?? []) {
        assert.equal(typeof dependency, 'string', `${plugin}: depend on blue-skills plugins by bare name`);
        assert.ok(folders.includes(dependency), `${plugin} depends on ${dependency}, which isn't in blue-skills`);
      }
    }
  });

  it('offers every plugin in scripts/install.sh', () => {
    const script = readFileSync(join(ROOT, 'scripts/install.sh'), 'utf8');
    const names = /^NAMES=\(([^)]*)\)/m.exec(script)[1].trim().split(/\s+/);

    assert.deepEqual([...names].sort(), folders.filter((name) => name !== 'all').sort());
  });
});

describe('the skills', () => {
  it('match their folder names and are unique across plugins', () => {
    const seen = new Map();

    for (const plugin of folders) {
      for (const skill of skills(plugin)) {
        const name = frontmatterName(join(PLUGINS, plugin, 'skills', skill, 'SKILL.md'));
        // No name means the folder's name, which Claude Code uses.
        if (name) assert.equal(name, skill, `${plugin}/${skill}: name and folder differ`);
        assert.ok(!seen.has(skill), `${skill} is in both ${seen.get(skill)} and ${plugin}`);
        seen.set(skill, plugin);
      }
    }
  });

  it('never let blue name a skill from a non-coding plugin', () => {
    // Generic words (design, answer, film, dream) can't be told apart from prose, so the check looks for the
    // namespaced form and for the names that only those skills use.
    const distinctive = NON_CODING.flatMap(skills).filter((name) => name.includes('-') || ['copywriter', 'stageshow'].includes(name));
    const patterns = [...NON_CODING.map((plugin) => `${plugin}:`), ...distinctive.map((name) => `\`${name}\``), ...distinctive.map((name) => `/${name}`)];

    for (const path of files(join(PLUGINS, 'blue'))) {
      const text = readFileSync(path, 'utf8');
      for (const pattern of patterns) assert.ok(!text.includes(pattern), `${relative(ROOT, path)} mentions ${pattern}`);
    }
  });

  it('never tell people to redeploy from a release tag (backend: a Promote on main with rc_tag)', () => {
    // The same rule as backend's scripts/ci/check-release-pipeline.mjs (noTagRedispatch), which checked
    // shipping-and-launch while it lived in backend: production refuses a deploy dispatched from a tag.
    const file = join(PLUGINS, 'blue/skills/shipping-and-launch/SKILL.md');

    assert.doesNotMatch(readFileSync(file, 'utf8'), /--ref (release-|\$\{?GITHUB_REF_NAME|\$\{\{\s*github\.ref_name)/);
  });

  it('never reach into another plugin by path', () => {
    for (const plugin of folders) {
      for (const path of files(join(PLUGINS, plugin))) {
        const text = readFileSync(path, 'utf8');
        for (const other of folders.filter((name) => name !== plugin)) {
          assert.ok(!text.includes(`plugins/${other}/`), `${relative(ROOT, path)} reaches into plugins/${other}/`);
        }
      }
    }
  });
});

describe('the deck engine', () => {
  it('is one design: build-slides and build-deck carry identical copies, with the same brand files', () => {
    const slides = 'plugins/blue/skills/build-slides';
    const design = 'plugins/marketing/skills/design';
    const pairs = [
      ['plugins/marketing/skills/build-deck/scripts/deck.py', `${slides}/scripts/deck.py`],
      [`${design}/scripts/brand.py`, `${slides}/scripts/brand.py`],
      ...['fonts/Geist-Variable.woff2', 'fonts/Geist-LICENSE.txt', 'grain-light.png', 'grain-dark.png', 'texture.png', 'bluefyn-logo.svg']
        .map((file) => [`${design}/assets/${file}`, `${slides}/assets/${file}`]),
    ];

    for (const [master, copy] of pairs) {
      assert.ok(readFileSync(join(ROOT, master)).equals(readFileSync(join(ROOT, copy))), `${copy} differs from ${master}: change them together`);
    }
  });
});
