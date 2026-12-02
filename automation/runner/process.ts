import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dockerCliEnvironment } from './docker-execution';
import { join } from 'node:path';
import { ROOT } from './env';
import { nativeBunFlags, nativePlaywrightEnv, type NativeLaunch } from './native-execution';

export async function runPlaywrightProcess(args: string[], env: Record<string,string>, signal?: AbortSignal,
  options: { cwd?: string; graceMs?: number; timeoutMs?: number; launch?: NativeLaunch } = {}) {
  signal?.throwIfAborted();
  const { launch } = options;
  const docker = !launch && ROOT === '/app' && process.env.R7_RUNNER_RUNTIME === 'docker'
    ? dockerCliEnvironment(tmpdir(), env) : undefined;
  const command = launch
    ? [launch.bun, ...nativeBunFlags(launch.root), launch.cli, 'test', '--config=' + join(launch.root, 'playwright.config.ts'), ...args]
    : [process.execPath, ...(docker ? nativeBunFlags(ROOT) : ['--no-env-file']), join(ROOT,'node_modules/@playwright/test/cli.js'),'test',...args];
  const child = Bun.spawn(command, {
    cwd: launch?.root ?? options.cwd ?? ROOT, env: launch ? nativePlaywrightEnv(launch, env) : docker?.env ?? env,
    stdout:'pipe', stderr:'pipe', detached:process.platform!=='win32',
  });
  let stopped = false, timedOut = false, forced = false;
  let escalation: ReturnType<typeof setTimeout> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const grace = options.graceMs ?? 20_000;
  const forceStop = () => {
    if (forced) return;
    try {
      if (process.platform === 'win32') child.kill('SIGKILL');
      else process.kill(-child.pid,'SIGKILL');
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
    forced = true;
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    child.kill('SIGINT');
    escalation = setTimeout(forceStop, grace);
  };
  if (signal) {
    signal.addEventListener('abort',stop,{once:true});
    if (signal.aborted) stop();
  } else {
    process.on('SIGINT',stop);
    process.on('SIGTERM',stop);
  }
  if (options.timeoutMs !== undefined) deadline = setTimeout(() => {
    timedOut = true;
    stop();
  }, Math.max(0, options.timeoutMs - grace));
  try {
    const [code,stdout,stderr]=await Promise.all([child.exited,new Response(child.stdout).text(),new Response(child.stderr).text()]);
    return {pid:child.pid,code,stdout,stderr,signal:child.signalCode===null?null:String(child.signalCode),timedOut};
  } finally {
    clearTimeout(escalation);clearTimeout(deadline);
    if (stopped) forceStop();
    if (docker) rmSync(docker.scratch, { recursive: true, force: true });
    signal?.removeEventListener('abort',stop);
    if (!signal) {process.off('SIGINT',stop);process.off('SIGTERM',stop);}
  }
}
