// Записывает исходную ошибку шага по событию Playwright, до последующих шагов очистки.
// Страницы не открывает, повторов и дополнительных PNG не делает.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';
import { redact, redactTestTitle } from './env';

export type FirstFailure = { title: string; project: string; retry: number; step: string; message: string };
export function firstFailures(file: string): FirstFailure[] {
  try { return readFileSync(file, 'utf8').split('\n').flatMap(line => {
    try {
      const value = JSON.parse(line);
      return value && ['title','project','step','message'].every(key => typeof value[key] === 'string') &&
        Number.isSafeInteger(value.retry) && value.retry >= 0 ? [value as FirstFailure] : [];
    } catch { return []; }
  }); }
  catch { return []; } // Повреждённая/недоступная диагностика не подменяет результат Playwright.
}

export default class FailureReporter implements Reporter {
  private readonly recorded = new WeakSet<TestResult>();
  private readonly outputFile: string | undefined;
  constructor(options: { outputFile?: string } = {}) {
    this.outputFile = options.outputFile ?? process.env.R7_FAILURE_DIAGNOSTICS_FILE;
  }
  onStepEnd(test: TestCase, result: TestResult, step: TestStep): void {
    if (!this.outputFile || step.category !== 'test.step' || !step.error || this.recorded.has(result)) return;
    this.recorded.add(result);
    try {
      const record: FirstFailure = { title: redactTestTitle(test.title), project: test.parent.project()?.name ?? '', retry: result.retry,
        step: redact(step.title), message: redact(step.error.message ?? step.error.value ?? 'Ошибка шага без сообщения') };
      mkdirSync(dirname(this.outputFile), { recursive: true });
      appendFileSync(this.outputFile, JSON.stringify(record) + '\n', { mode: 0o600 });
    } catch {
      console.warn('Диагностика: не удалось сохранить исходную ошибку шага; результат Playwright сохранён без подмены.');
    }
  }
}
