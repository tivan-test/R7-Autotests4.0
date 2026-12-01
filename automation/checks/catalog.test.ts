import { expect, test } from 'bun:test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import manifest from '../catalog/web-pc.json';
import { validateCatalog, verifyProductFiles } from '../catalog/entries';

const root = resolve(import.meta.dir, '../..');
const productDir = 'tests/web-pc';

function testId(prefix: 'SM' | 'RG', number: number): string {
  return `${prefix}-${String(number).padStart(4, '0')}`;
}

function withProductCopy(check: (directory: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), 'r7-catalog-'));
  try {
    cpSync(join(root, productDir), join(directory, productDir), { recursive: true });
    check(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('историческое ядро содержит ровно один setup и десять уникальных Smoke ID', () => {
  const ids = Array.from({ length: 11 }, (_, number) => testId('SM', number));
  expect(manifest.tests.map(({ id }) => id).sort()).toEqual(ids);
  expect(new Set(manifest.tests.map(({ file }) => file)).size).toBe(ids.length);
  for (const { id, role, file, sourceSha256 } of manifest.tests) {
    expect(role).toBe(id === 'SM-0000' ? 'setup' : 'smoke');
    const suffix = role === 'setup' ? 'setup' : 'spec';
    expect(file).toMatch(new RegExp(`^tests/web-pc/${role}/${id}-[^/]+\\.${suffix}\\.ts$`));
    expect(sourceSha256).toMatch(/^[a-f0-9]{64}$/);
  }
});

test('список занятых ID сохраняет все ранее выданные номера', () => {
  const issuedIds = [
    ...Array.from({ length: 49 }, (_, index) => testId('RG', index + 1)),
    ...Array.from({ length: 29 }, (_, index) => testId('SM', index)),
  ];
  expect([...manifest.issuedIds].sort()).toEqual(issuedIds);
  for (const { id } of manifest.tests) expect(manifest.issuedIds).toContain(id);
  expect(new Set(manifest.tests.map(test => test.registryRowId)).size).toBe(manifest.tests.length);
});

test('все файлы web-pc совпадают с составом и хешами манифеста', () => {
  verifyProductFiles(root);
});

test('проверка обнаруживает лишний .spec.ts в копии каталога', () => {
  withProductCopy(directory => {
    const extra = 'tests/web-pc/smoke/extra.spec.ts';
    writeFileSync(join(directory, extra), 'export {};\n');
    expect(() => verifyProductFiles(directory)).toThrow(`Лишний файл: ${extra}`);
  });
});

test('проверка обнаруживает изменение одного ожидания в копии каталога', () => {
  withProductCopy(directory => {
    const file = 'tests/web-pc/smoke/SM-0001-chats-section.spec.ts';
    const path = join(directory, file);
    const source = readFileSync(path, 'utf8');
    const originalExpectation = 'await expect(calls).toHaveCount(1);';
    expect(source).toContain(originalExpectation);
    writeFileSync(path, source.replace(originalExpectation, 'await expect(calls).toHaveCount(2);'));
    expect(() => verifyProductFiles(directory)).toThrow(`Не совпадает SHA-256: ${file}`);
  });
});

test('C2 fix2 explicitly declared UUIDs of original entries must be valid', () => {
  const valid=structuredClone(manifest);
  expect(()=>validateCatalog(valid)).not.toThrow();
  for (const sourceUuid of ['',null,'not-a-uuid']) {
    const catalog=structuredClone(valid);
    Object.assign(catalog.tests[1],{sourceUuid});
    expect(()=>validateCatalog(catalog)).toThrow(/UUID источника/);
  }
});

test('C2 fix2 declared UUIDs must be unique across original and campaign entries', () => {
  const catalog=structuredClone(manifest);
  Object.assign(catalog.tests[1],{sourceUuid:catalog.campaignTests[0].sourceUuid});
  expect(()=>validateCatalog(catalog)).toThrow(/UUID источника/);
  const original=structuredClone(manifest);
  const firstSource='8753ac75-f78d-47c9-8dfd-59ad21144638';
  Object.assign(original.tests[1],{sourceUuid:firstSource});
  expect(()=>validateCatalog(original)).toThrow(/зафиксирован/);
  Object.assign(original.tests[2],{sourceUuid:firstSource});
  expect(()=>validateCatalog(original)).toThrow(/UUID источника/);
});
