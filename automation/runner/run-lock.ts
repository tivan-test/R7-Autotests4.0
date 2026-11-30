import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export class RunLockBusy extends Error {
  constructor() {
    super('Каталог результатов занят другим Runner. Проверьте владельца блокировки.');
  }
}

export function acquireRunLock(runsDirectory: string): () => void {
  mkdirSync(runsDirectory, { recursive: true, mode: 0o700 });
  const guard = join(runsDirectory, '.runner-active');
  try {
    mkdirSync(guard, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new RunLockBusy();
    throw error;
  }

  const created = lstatSync(guard);
  const owner = join(guard, 'owner');
  const claim = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), id: randomUUID() }) + '\n';
  // Leave a failed or abruptly interrupted acquisition closed for manual inspection.
  writeFileSync(owner, claim, { mode: 0o600, flag: 'wx' });
  let released = false;
  return () => {
    if (released) return;
    const current = lstatSync(guard);
    if (!current.isDirectory() || current.dev !== created.dev || current.ino !== created.ino ||
        !lstatSync(owner).isFile() || readFileSync(owner, 'utf8') !== claim) {
      throw new Error('Владелец блокировки Runner изменился. Блокировка оставлена на месте.');
    }
    unlinkSync(owner);
    rmdirSync(guard);
    released = true;
  };
}
