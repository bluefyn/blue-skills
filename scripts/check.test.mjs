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
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLUGINS = join(ROOT, 'plugins');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const marketplace = json(join(ROOT, '.claude-plugin/marketplace.json'));
const folders = readdirSync(PLUGINS).filter((name) => statSync(join(PLUGINS, name)).isDirectory());
const concreteFolders = folders.filter((name) => name !== 'all');
const manifest = (name) => json(join(PLUGINS, name, '.claude-plugin/plugin.json'));
const antigravityManifest = (name) => json(join(PLUGINS, name, '.antigravity-plugin/plugin.json'));

const ANTIGRAVITY_ALLOWED_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'description',
  'version',
  'disabled',
  'logo',
  'suggestedPrompts',
  'skills',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'extensions',
]);
const FLAT_HOOK_EVENTS = new Set(['SessionStart', 'PreInvocation', 'PostInvocation', 'Stop']);
const GROUPED_HOOK_EVENTS = new Set(['PreToolUse', 'PostToolUse']);
const ANTIGRAVITY_BODY_MAX_BYTES = 24_000;

const NON_CODING = ['marketing', 'compliance'];
const TEXT = /\.(md|mjs|cjs|js|ts|tsx|json|sh|py|html|yaml|yml|txt)$/;

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : files(path);
    return TEXT.test(entry.name) ? [path] : [];
  });
}

function skillsIn(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(({ name }) => {
      const path = join(dir, name, 'SKILL.md');
      assert.ok(existsSync(path) && statSync(path).isFile(), `missing ${relative(ROOT, path)}`);
      return name;
    });
}

function skills(plugin) {
  return plugin === 'all' ? [] : skillsIn(join(PLUGINS, plugin, 'skills'));
}

function antigravitySkillEntries(plugin) {
  const root = join(PLUGINS, plugin);
  const dirs = [join(root, 'skills')];
  const agyPath = join(root, '.antigravity-plugin/plugin.json');
  if (existsSync(agyPath)) {
    const extra = antigravityManifest(plugin).skills;
    const extras = typeof extra === 'string' ? [extra] : Array.isArray(extra) ? extra : [];
    for (const rel of extras) dirs.push(resolve(root, rel));
  }
  return dirs.flatMap((dir) => skillsIn(dir).map((name) => ({ name, path: join(dir, name, 'SKILL.md') })));
}

const frontmatter = (path) => {
  const raw = readFileSync(path, 'utf8');
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  return { head: match?.[1] ?? '', body: match?.[2] ?? raw };
};
const frontmatterField = (head, field) => new RegExp(`^${field}:[ \\t]*(.+)$`, 'm').exec(head)?.[1].trim();

describe('the marketplace', () => {
  it('offers the same skill plugins in the local Codex catalog', () => {
    const catalog = json(join(ROOT, '.agents/plugins/marketplace.json'));
    assert.equal(catalog.name, marketplace.name);
    assert.deepEqual(catalog.plugins.map((p) => p.name).sort(), [...concreteFolders].sort());
    for (const { name, source } of catalog.plugins) {
      assert.deepEqual(source, { source: 'local', path: `./plugins/${name}` });
    }
  });

  it('uses the Codex plugin root for the film server without Claude-only variables', () => {
    const root = join(PLUGINS, 'marketing');
    const plugin = json(join(root, '.codex-plugin/plugin.json'));
    assert.equal(plugin.name, 'marketing');
    assert.equal(plugin.version, manifest('marketing').version);
    assert.equal(plugin.skills, './skills/');
    const film = plugin.mcpServers['bluefyn-film'];
    assert.equal(film.cwd, '.');
    const agyFilm = json(join(root, 'mcp_config.json')).mcpServers['bluefyn-film'];
    assert.equal(film.command, agyFilm.command);
    assert.deepEqual(film.args, agyFilm.args.map((arg) => arg.replace('${PLUGIN_ROOT}', '.')));
    for (const arg of film.args) assert.ok(existsSync(join(root, arg)), arg);
  });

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

  it('offers every plugin in scripts/install.sh and scripts/install-antigravity.sh', () => {
    const expected = concreteFolders.slice().sort();
    for (const rel of ['scripts/install.sh', 'scripts/install-antigravity.sh']) {
      const script = readFileSync(join(ROOT, rel), 'utf8');
      const names = /^NAMES=\(([^)]*)\)/m.exec(script)[1].trim().split(/\s+/);
      assert.deepEqual([...names].sort(), expected, `${rel}: NAMES differs from plugins/`);
    }
  });
});

describe('Antigravity packaging', () => {
  it('gives every concrete plugin a valid .antigravity-plugin/plugin.json in step with marketplace.json', () => {
    for (const plugin of concreteFolders) {
      const agy = antigravityManifest(plugin);
      const claude = manifest(plugin);
      assert.equal(agy.name, plugin, `${plugin}: antigravity name differs`);
      assert.match(agy.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.equal(agy.version, claude.version, `${plugin}: antigravity and claude versions differ`);
      assert.ok(typeof agy.description === 'string' && agy.description.trim().length > 0, `${plugin}: missing description`);
      for (const key of Object.keys(agy)) {
        assert.ok(ANTIGRAVITY_ALLOWED_KEYS.has(key), `${plugin}: unknown Antigravity plugin.json key "${key}"`);
      }
      if (agy.suggestedPrompts !== undefined) {
        assert.ok(Array.isArray(agy.suggestedPrompts) && agy.suggestedPrompts.length <= 3, `${plugin}: suggestedPrompts max 3`);
      }
      if (agy.logo !== undefined) {
        assert.ok(existsSync(join(PLUGINS, plugin, agy.logo)), `${plugin}: logo ${agy.logo} does not exist`);
      }
      if (agy.skills !== undefined) {
        const extras = typeof agy.skills === 'string' ? [agy.skills] : agy.skills;
        for (const rel of extras) {
          assert.ok(existsSync(resolve(PLUGINS, plugin, rel)), `${plugin}: extra skills dir ${rel} does not exist`);
        }
      }
    }
  });

  it('gives every Antigravity skill matching name, description, unique names, and body within 24 KB', () => {
    const seen = new Map();
    for (const plugin of concreteFolders) {
      for (const entry of antigravitySkillEntries(plugin)) {
        const { head, body } = frontmatter(entry.path);
        const name = frontmatterField(head, 'name');
        // Quoted, single-line descriptions are valid in both JSON and YAML, including colons and '#'.
        const desc = JSON.parse(frontmatterField(head, 'description'));
        assert.equal(name, entry.name, `${plugin}/${entry.name}: frontmatter name must match folder for Antigravity`);
        assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        assert.ok(name.length <= 64 && typeof desc === 'string' && desc.trim() && desc.length <= 1024, entry.path);
        assert.ok(body.trim(), `${entry.path}: empty skill`);
        assert.ok(
          Buffer.byteLength(body, 'utf8') <= ANTIGRAVITY_BODY_MAX_BYTES,
          `${plugin}/${entry.name}: SKILL.md body exceeds Antigravity 24 KB limit`,
        );
        assert.ok(!seen.has(entry.name), `${entry.name} is in both ${seen.get(entry.name)} and ${plugin}`);
        seen.set(entry.name, plugin);
      }
    }
  });

  it('ships valid root hooks.json with existing relative scripts', () => {
    for (const plugin of concreteFolders) {
      const hooksPath = join(PLUGINS, plugin, 'hooks.json');
      if (!existsSync(hooksPath)) continue;
      const hooks = json(hooksPath);
      const root = join(PLUGINS, plugin);
      for (const [groupName, group] of Object.entries(hooks)) {
        for (const [event, entries] of Object.entries(group)) {
          if (event === 'enabled') continue;
          assert.ok(Array.isArray(entries), `${plugin}/hooks.json ${groupName}.${event}: must be array`);
          if (FLAT_HOOK_EVENTS.has(event)) {
            for (const handler of entries) {
              assert.equal(typeof handler.command, 'string', `${plugin}/hooks.json ${groupName}.${event}: missing command`);
              assert.ok(!handler.command.includes('${PLUGIN_ROOT}'), `${plugin}/hooks.json: use relative path instead of \${PLUGIN_ROOT}`);
              const rel = /\.\/([^\s"']+)/.exec(handler.command)?.[1];
              if (rel) assert.ok(existsSync(join(root, rel)), `${plugin}/hooks.json: script ./${rel} does not exist`);
            }
          } else if (GROUPED_HOOK_EVENTS.has(event)) {
            for (const block of entries) {
              assert.equal(typeof block.matcher, 'string', `${plugin}/hooks.json ${groupName}.${event}: missing matcher`);
              assert.ok(Array.isArray(block.hooks) && block.hooks.length > 0);
              for (const handler of block.hooks) {
                assert.equal(typeof handler.command, 'string');
                assert.ok(!handler.command.includes('${PLUGIN_ROOT}'));
                const rel = /\.\/([^\s"']+)/.exec(handler.command)?.[1];
                if (rel) assert.ok(existsSync(join(root, rel)), `${plugin}/hooks.json: script ./${rel} does not exist`);
              }
            }
          } else {
            assert.fail(`${plugin}/hooks.json: unsupported Antigravity event ${event}`);
          }
        }
      }
    }
  });

  it('ships valid root mcp_config.json with existing ${PLUGIN_ROOT} paths', () => {
    for (const plugin of concreteFolders) {
      const mcpPath = join(PLUGINS, plugin, 'mcp_config.json');
      if (!existsSync(mcpPath)) continue;
      const config = json(mcpPath);
      const root = join(PLUGINS, plugin);
      assert.ok(config.mcpServers && typeof config.mcpServers === 'object');
      for (const [serverName, server] of Object.entries(config.mcpServers)) {
        for (const arg of server.args ?? []) {
          const match = /^\$\{PLUGIN_ROOT\}\/(.+)$/.exec(arg);
          if (match) assert.ok(existsSync(join(root, match[1])), `${plugin}/mcp_config.json ${serverName}: missing ${match[1]}`);
        }
      }
    }
  });
});

describe('the skills', () => {
  it('keeps invocation policies and routing examples in sync with the installed skills', () => {
    const prompts = json(join(ROOT, 'scripts/skill-prompts.json'));
    const actual = { automatic: [], manual: [] };
    for (const plugin of concreteFolders) {
      for (const skill of skills(plugin)) {
        const dir = join(PLUGINS, plugin, 'skills', skill);
        const { head } = frontmatter(join(dir, 'SKILL.md'));
        const manual = frontmatterField(head, 'disable-model-invocation') === 'true';
        const policy = join(dir, 'agents/openai.yaml');
        const explicit = existsSync(policy) && /^  allow_implicit_invocation: false$/m.test(readFileSync(policy, 'utf8'));
        assert.equal(explicit, manual, `${skill}: Claude and Codex invocation settings differ`);
        actual[manual ? 'manual' : 'automatic'].push(skill);
      }
    }
    for (const mode of Object.keys(actual)) assert.deepEqual(actual[mode].sort(), Object.keys(prompts[mode]).sort());
    const cases = [...Object.values(prompts.automatic), ...Object.values(prompts.manual), ...prompts.unrelated];
    assert.ok(cases.every((prompt) => prompt.trim()));
    assert.equal(new Set(cases).size, cases.length);
  });

  it('forwards each Claude BLUE command to the corresponding shared skill', () => {
    const blue = join(PLUGINS, 'blue');
    const commands = readdirSync(join(blue, 'commands')).filter((file) => file.endsWith('.md'));
    const phases = skills('blue').filter((name) => name.startsWith('blue-'));
    assert.deepEqual(commands.sort(), phases.map((name) => name.slice(5) + '.md').sort());
    for (const file of commands) {
      const name = 'blue-' + file.slice(0, -3);
      const skill = frontmatter(join(blue, 'skills', name, 'SKILL.md'));
      const command = frontmatter(join(blue, 'commands', file));
      assert.equal(frontmatterField(skill.head, 'user-invocable'), 'false', name);
      assert.equal(frontmatterField(command.head, 'description'), frontmatterField(skill.head, 'description'), name);
      assert.ok(command.body.includes(`\${CLAUDE_PLUGIN_ROOT}/skills/${name}/SKILL.md`), name);
      assert.match(command.body, /\$ARGUMENTS\b/);
    }
  });

  it('resolves bundled references and sibling skills without Claude plugin variables', () => {
    for (const plugin of concreteFolders) {
      for (const name of skills(plugin)) {
        const dir = join(PLUGINS, plugin, 'skills', name);
        const { body } = frontmatter(join(dir, 'SKILL.md'));
        assert.ok(!body.includes('${CLAUDE_PLUGIN_ROOT}'), name);
        // Bare scripts/ paths can refer to the target checkout. Only check explicitly bundled helpers.
        const refs = /(?:^|[\s`"('])(\.\.\/[\w-]+\/(?:SKILL\.md|(?:references|scripts|examples)\/[\w./-]+\.\w+)|references\/[\w./-]+\.md|<skill>\/[\w./-]+\.\w+)/g;
        for (const [, path] of body.matchAll(refs)) {
          assert.ok(existsSync(join(dir, path.replace(/^<skill>\//, ''))), `${name}: missing ${path}`);
        }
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
