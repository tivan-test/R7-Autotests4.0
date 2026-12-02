import { expect, test } from 'bun:test';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a single actor can address a configured peer by display name without receiving peer credentials', () => {
  const project = join(import.meta.dir, '../..');
  const root = mkdtempSync(join(tmpdir(), 'r7-peer-env-'));
  try {
    mkdirSync(join(root, 'automation/runner'), { recursive: true });
    mkdirSync(join(root, 'private'));
    cpSync(join(project, 'automation/runner/env.ts'), join(root, 'automation/runner/env.ts'));
    cpSync(join(project, 'automation/runner/browsers.ts'), join(root, 'automation/runner/browsers.ts'));
    cpSync(join(project, 'automation/settings.env'), join(root, 'automation/settings.env'));
    symlinkSync(join(project, 'node_modules'), join(root, 'node_modules'), 'dir');
    const probe = `import { loadRunnerEnv, testEnv } from './automation/runner/env';
      const child = loadRunnerEnv([1]);
      console.log(JSON.stringify([child, testEnv([])].map(env =>
        Object.fromEntries(Object.entries(env).filter(([k]) => /^R7_USER[23]_/.test(k))))));`;
    function run(properties: string[], override: Record<string, string> = {}) {
      writeFileSync(join(root, 'private/.env.r7'), properties.join('\n'));
      const proc = Bun.spawnSync([process.execPath, '--no-env-file', '-e', probe], {
        cwd: root, env: { PATH: process.env.PATH, R7_USER1_LOGIN: 'actor-login', R7_USER1_PASSWORD: 'actor-pass',
          R7_USER1_FULL_NAME: 'Actor', ...override },
      });
      expect(proc.exitCode, proc.stderr.toString()).toBe(0);
      return JSON.parse(proc.stdout.toString());
    }
    const credentials = ['R7_USER2_LOGIN=peer-login', 'R7_USER2_PASSWORD=peer-pass', 'R7_USER3_FULL_NAME=Third'];
    expect(run([...credentials, 'R7_USER2_FULL_NAME=Directory Peer'])).toEqual([{ R7_USER2_FULL_NAME: 'Directory Peer' }, {}]);
    expect(run(['R7_USER2_FULL_NAME=Directory Peer'], { R7_USER2_FULL_NAME: 'Override' })).toEqual([{ R7_USER2_FULL_NAME: 'Override' }, {}]);
    expect(run(credentials)).toEqual([{}, {}]);
    for (const alias of ['peer-login', 'peer-pass']) {
      expect(run(credentials, { R7_USER2_FULL_NAME: alias })).toEqual([{}, {}]);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
