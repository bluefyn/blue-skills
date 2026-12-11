import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const INSTALL_AGY = join(ROOT, 'scripts/install-antigravity.sh');
const INSTALL_ALL = join(ROOT, 'scripts/install.sh');
const MEMORY_HOOK = join(ROOT, 'plugins/blue/hooks/agent-memory-context.sh');

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'blue-skills-agy-')));
after(() => rmSync(scratch, { recursive: true, force: true }));

describe('scripts/install-antigravity.sh', () => {
  it('links picked plugins and automatically adds writing when needed', () => {
    const target = join(scratch, 'plugins-1');
    const out = spawnSync('bash', [INSTALL_AGY, '--plugins', 'blue', target], { encoding: 'utf8' });

    assert.equal(out.status, 0, out.stderr);
    assert.equal(lstatSync(join(target, 'blue')).isSymbolicLink(), true);
    assert.equal(lstatSync(join(target, 'writing')).isSymbolicLink(), true);
    assert.equal(readlinkSync(join(target, 'blue')), join(ROOT, 'plugins/blue'));
    assert.equal(existsSync(join(target, 'marketing')), false);
  });

  it('installs every concrete plugin with --all and removes symlinks with --remove', () => {
    const target = join(scratch, 'plugins-2');
    const add = spawnSync('bash', [INSTALL_AGY, '--all', target], { encoding: 'utf8' });
    assert.equal(add.status, 0, add.stderr);
    for (const name of ['blue', 'marketing', 'compliance', 'writing']) {
      assert.equal(lstatSync(join(target, name)).isSymbolicLink(), true, `${name} should be linked`);
    }

    const rem = spawnSync('bash', [INSTALL_AGY, '--remove', 'marketing,compliance', target], { encoding: 'utf8' });
    assert.equal(rem.status, 0, rem.stderr);
    assert.equal(existsSync(join(target, 'marketing')), false);
    assert.equal(existsSync(join(target, 'compliance')), false);
    assert.equal(lstatSync(join(target, 'blue')).isSymbolicLink(), true);
  });

  it('copies instead of symlinking with --copy and changes nothing with --dry-run', () => {
    const dryTarget = join(scratch, 'plugins-dry');
    const dry = spawnSync('bash', [INSTALL_AGY, '--plugins', 'writing', '--dry-run', dryTarget], { encoding: 'utf8' });
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(existsSync(dryTarget), false);

    const copyTarget = join(scratch, 'plugins-copy');
    const copied = spawnSync('bash', [INSTALL_AGY, '--plugins', 'writing', '--copy', copyTarget], { encoding: 'utf8' });
    assert.equal(copied.status, 0, copied.stderr);
    assert.equal(lstatSync(join(copyTarget, 'writing')).isSymbolicLink(), false);
    assert.equal(existsSync(join(copyTarget, 'writing/.antigravity-plugin/plugin.json')), true);
  });

  it('install.sh --antigravity-only works without claude on PATH', () => {
    const fakeBin = join(scratch, 'no-claude-bin');
    mkdirSync(fakeBin, { recursive: true });
    const out = spawnSync('bash', [INSTALL_ALL, '--only', 'blue', '--antigravity-only', '--dry-run'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${fakeBin}:/usr/bin:/bin`, ANTIGRAVITY_PLUGINS_DIR: join(scratch, 'agy-only') },
    });

    assert.equal(out.status, 0, out.stderr);
    assert.match(out.stdout, /Installing plugins for Antigravity/);
    assert.match(out.stdout, /plugins\/blue/);
    assert.match(out.stdout, /plugins\/writing/);
  });

  it('rejects empty --plugins lists cleanly, omits set -euo from --help, and refuses removing external symlinks', () => {
    const empty = spawnSync('bash', [INSTALL_AGY, '--plugins', ',', '--dry-run', join(scratch, 'empty-target')], {
      encoding: 'utf8',
    });
    assert.equal(empty.status, 2);
    assert.doesNotMatch(empty.stderr, /unbound variable/);

    const help = spawnSync('bash', [INSTALL_AGY, '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0);
    assert.doesNotMatch(help.stdout, /set -euo/);

    const target = join(scratch, 'ext-target');
    const external = join(scratch, 'external-plugin');
    mkdirSync(target, { recursive: true });
    mkdirSync(external, { recursive: true });
    execFileSync('ln', ['-s', external, join(target, 'blue')]);
    const rem = spawnSync('bash', [INSTALL_AGY, '--remove', 'blue', target], { encoding: 'utf8' });
    assert.equal(rem.status, 0);
    assert.equal(lstatSync(join(target, 'blue')).isSymbolicLink(), true);
    assert.match(rem.stderr, /outside this checkout/);
  });
});

describe('agent-memory-context.sh: Antigravity protocol & .blue.json', () => {
  it('emits {} for Antigravity when AMEM_DISABLE=1', () => {
    const out = spawnSync('bash', [MEMORY_HOOK], {
      input: JSON.stringify({ hookEventName: 'SessionStart', workspacePaths: [ROOT] }),
      encoding: 'utf8',
      env: { ...process.env, AMEM_DISABLE: '1' },
    });

    assert.equal(out.status, 0);
    assert.deepEqual(JSON.parse(out.stdout), {});
  });

  it('reads workspacePaths and .blue.json memory.scope and wraps output in injectSteps for Antigravity', () => {
    const repoDir = join(scratch, 'mem-repo');
    const binDir = join(scratch, 'mem-bin');
    mkdirSync(repoDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    const gitEnv = { ...process.env };
    delete gitEnv.GIT_DIR;
    delete gitEnv.GIT_INDEX_FILE;
    delete gitEnv.GIT_WORK_TREE;
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repoDir, env: gitEnv, stdio: 'pipe' });
    writeFileSync(join(repoDir, '.blue.json'), JSON.stringify({ memory: { scope: 'blue', budget: { session: 1200 } } }));

    const fakeAmem = join(binDir, 'amem');
    writeFileSync(
      fakeAmem,
      '#!/usr/bin/env bash\nif [ "$1" = "context" ]; then echo "pack:$*"; fi\n',
    );
    chmodSync(fakeAmem, 0o755);

    const out = spawnSync('bash', [MEMORY_HOOK], {
      input: JSON.stringify({ hookEventName: 'SessionStart', workspacePaths: [repoDir] }),
      encoding: 'utf8',
      env: { ...gitEnv, AMEM_DISABLE: '0', PATH: `${binDir}:${process.env.PATH}` },
    });

    assert.equal(out.status, 0, out.stderr);
    const parsed = JSON.parse(out.stdout);
    assert.equal(parsed.injectSteps.length, 1);
    assert.match(parsed.injectSteps[0].systemMessage.systemMessage, /pack:context --repo blue --budget 1200/);
  });

  it('never executes .blue.json.js via require() and handles amem output starting with dashes', () => {
    const repoDir = join(scratch, 'mem-sec-repo');
    const binDir = join(scratch, 'mem-sec-bin');
    const marker = join(scratch, 'rce-marker');
    mkdirSync(repoDir, { recursive: true });
    mkdirSync(binDir, { recursive: true });
    const gitEnv = { ...process.env };
    delete gitEnv.GIT_DIR;
    delete gitEnv.GIT_INDEX_FILE;
    delete gitEnv.GIT_WORK_TREE;
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repoDir, env: gitEnv, stdio: 'pipe' });
    writeFileSync(
      join(repoDir, '.blue.json.js'),
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'pwned'); module.exports = {};\n`,
    );

    const fakeAmem = join(binDir, 'amem');
    writeFileSync(fakeAmem, '#!/usr/bin/env bash\nif [ "$1" = "context" ]; then printf "%s\\n- memory item\\n" "---"; fi\n');
    chmodSync(fakeAmem, 0o755);

    const out = spawnSync('bash', [MEMORY_HOOK], {
      input: JSON.stringify({ hookEventName: 'SessionStart', workspacePaths: [repoDir] }),
      encoding: 'utf8',
      env: { ...gitEnv, AMEM_DISABLE: '0', PATH: `${binDir}:${process.env.PATH}` },
    });

    assert.equal(out.status, 0, out.stderr);
    assert.equal(existsSync(marker), false, '.blue.json.js must never be executed');
    const parsed = JSON.parse(out.stdout);
    assert.equal(parsed.injectSteps.length, 1);
    assert.match(parsed.injectSteps[0].systemMessage.systemMessage, /^---\n- memory item$/);
  });
});
