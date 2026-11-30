import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { parse } from 'dotenv';
import type { AccountNumber } from './accounts';
import { verifiedYandexExecutableKey } from './browsers';

export const ROOT = resolve(import.meta.dir, '../..');
export const RUN_RUNS = join(ROOT, 'private', 'runs', 'run');
const standDefaults = parse(readFileSync(join(ROOT, 'automation', 'settings.env')));
const fields = ['LOGIN', 'PASSWORD', 'FULL_NAME'] as const;
const standKeys = ['BASE_URL', 'CORP_LOGIN_HOST'] as const;
const accountKeys = (account: AccountNumber) => fields.map(field => `R7_USER${account}_${field}`);
const credentialKeys = ([1, 2, 3] as const).flatMap(accountKeys);
const systemKeys = [
  'PATH', 'HOME', 'USERPROFILE', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR',
  'DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'PLAYWRIGHT_BROWSERS_PATH', 'TZ',
];

export function baseUrl(value = process.env.BASE_URL || standDefaults.BASE_URL): string {
  const url = URL.parse(value.trim());
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw new Error('Неверный BASE_URL стенда.');
  return url.origin;
}

export function loadRunnerEnv(accounts: readonly AccountNumber[],
  settingsDirectory = join(ROOT, 'private')): Record<string, string> {
  const path = join(settingsDirectory, '.env.r7');
  const file = process.env.R7_NO_DOTENV !== '1' && existsSync(path) ? parse(readFileSync(path)) : {};
  for (const key of [...standKeys, ...accounts.flatMap(accountKeys)]) {
    const value = process.env[key] || file[key] || standDefaults[key];
    if (value) process.env[key] = value;
  }
  process.env.BASE_URL = baseUrl();
  if (!process.env.CORP_LOGIN_HOST?.trim()) throw new Error('Не задан CORP_LOGIN_HOST.');
  for (const key of accounts.flatMap(accountKeys)) {
    if (!process.env[key]?.trim()) throw new Error(`Не задан ${key}.`);
  }
  const child = testEnv(accounts);
  if (accounts.includes(1) && !accounts.includes(2)) {
    const name = (process.env.R7_USER2_FULL_NAME || file.R7_USER2_FULL_NAME)?.trim();
    const aliasesCredential = credentialKeys.some(key => !key.endsWith('_FULL_NAME') &&
      [process.env[key], file[key]].some(value => value?.trim() === name));
    if (name && !aliasesCredential) {
      process.env.R7_USER2_FULL_NAME = name; // Include the peer name in report redaction.
      child.R7_USER2_FULL_NAME = name;
    }
  }
  return child;
}

export function testEnv(accounts: readonly AccountNumber[]): Record<string, string> {
  const keys = [...systemKeys, ...standKeys, ...accounts.flatMap(accountKeys)];
  return { ...Object.fromEntries(keys.flatMap(key => process.env[key] === undefined ? [] : [[key, process.env[key]]])), CI: '1', FORCE_COLOR: '0' };
}

export function loadNativeJuxtToken(settingsDirectory = join(ROOT, 'private')): void {
  if (process.env.R7_RUNNER_RUNTIME === 'docker' || process.env.R7_NO_DOTENV === '1' ||
      process.env.JUXT_TOKEN_CODEX !== undefined || process.env.JUXT_TOKEN !== undefined) return;
  const path = join(settingsDirectory, '.env.juxt');
  if (!existsSync(path)) return;
  const file = parse(readFileSync(path));
  const token = file.JUXT_TOKEN_CODEX ?? file.JUXT_TOKEN;
  if (token !== undefined) process.env.JUXT_TOKEN_CODEX = token;
}

export function redact(text: string, additionalValues: readonly string[] = []): string {
  const plain = stripVTControlCharacters(text);
  const sensitive = Object.entries(process.env).flatMap(([key, value]) =>
    value && (key === 'JUXT_TOKEN_CODEX' || key === 'R7_YANDEX_EXECUTABLE' || key === verifiedYandexExecutableKey || credentialKeys.includes(key) ||
      (value.length >= 4 && /(?:TOKEN|KEY|PASSWORD|SECRET)$/.test(key))) ? [value] : []);
  const values = new Set([...sensitive, ...additionalValues].flatMap(value =>
    value ? [value, JSON.stringify(value).slice(1, -1)] : []));
  if (!values.size) return plain;
  const pattern = [...values].sort((a, b) => b.length - a.length)
    .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return plain.replace(new RegExp(pattern, 'g'), '***');
}

export function redactTestTitle(title: string, additionalValues?: readonly string[]): string {
  const prefix = /^(?:SM|RG)-\d{4} /.exec(title)?.[0] ?? '';
  return prefix + redact(title.slice(prefix.length), additionalValues);
}
