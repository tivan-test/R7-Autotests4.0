import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, testEnv } from '../runner/env';

const browserTest = test.skipIf(process.env.R7_TEST_ACCOUNT_SIGNALS !== '1');
for (const engine of ['chromium', 'firefox', 'webkit']) for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  browserTest(`account browser leaves ${signal} finalization to its caller (${engine})`, async () => {
    const directory = mkdtempSync(join(tmpdir(), 'r7-account-signal-'));
    const ready = join(directory, 'ready.json'), finalized = join(directory, 'finalized.json');
    let child: ReturnType<typeof Bun.spawn> | undefined;
    try {
      const fixture = join(directory, 'child.ts');
      writeFileSync(fixture, `
        import { writeFileSync } from 'node:fs';
        import { withAccountBrowser } from ${JSON.stringify(join(ROOT, 'automation/runner/accounts.ts'))};
        import { localBrowserProcess } from ${JSON.stringify(join(ROOT, 'automation/runner/attempt-browser-evidence.ts'))};
        import { acquireRunLock } from ${JSON.stringify(join(ROOT, 'automation/runner/run-lock.ts'))};
        const abort = new AbortController();
        process.on(${JSON.stringify(signal)}, () => abort.abort(${JSON.stringify(signal)}));
        const release = acquireRunLock(${JSON.stringify(directory)});
        try {
          try {
            await withAccountBrowser(${JSON.stringify(engine)}, abort.signal, async browser => {
              const context = await browser.newContext();
              const page = await context.newPage();
              await page.setContent('<p>Local signal fixture</p>');
              writeFileSync(${JSON.stringify(ready)}, JSON.stringify({ browserPid: localBrowserProcess(browser)?.process.pid }));
              await new Promise((_, reject) => abort.signal.addEventListener('abort', () => reject(abort.signal.reason), { once: true }));
            });
          } catch (error) { if (!abort.signal.aborted) throw error; }
          // Real finalization can yield for I/O after the browser is closed.
          await Bun.sleep(200);
          writeFileSync(${JSON.stringify(finalized)}, JSON.stringify({ signal: abort.signal.reason, status: 'interrupted' }));
          process.exitCode = ${signal === 'SIGINT' ? 130 : 143};
        } finally { release(); }
      `);
      child = Bun.spawn([process.execPath, fixture], { env: testEnv([]), stdout: 'pipe', stderr: 'pipe' });
      const deadline = Date.now() + 12_000;
      while (!existsSync(ready) && child.exitCode === null && Date.now() < deadline) await Bun.sleep(20);
      expect(existsSync(ready)).toBe(true);
      const { browserPid } = JSON.parse(readFileSync(ready, 'utf8'));
      expect(Number.isInteger(browserPid)).toBe(true);
      process.kill(child.pid, signal);
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const exited = await Promise.race([child.exited, new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(Error('Account browser caller did not exit after signal')), 5_000);
        })]);
        expect(exited).toBe(signal === 'SIGINT' ? 130 : 143);
      } finally { clearTimeout(timeout); }
      expect(existsSync(finalized)).toBe(true);
      expect(JSON.parse(readFileSync(finalized, 'utf8'))).toEqual({ signal, status: 'interrupted' });
      expect(existsSync(join(directory, '.runner-active'))).toBe(false);
      const state = Bun.spawnSync(['ps', '-o', 'stat=', '-p', String(browserPid)]).stdout.toString().trim();
      expect(!state || state.startsWith('Z')).toBe(true);
    } finally {
      if (child && child.exitCode === null) { child.kill('SIGKILL'); await child.exited; }
      rmSync(directory, { recursive: true, force: true });
    }
  }, 25_000);
}
