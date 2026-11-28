import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { expectOfficeCaption } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { isGeneratedName } from '../../tests/web-pc/fixtures/generated-name';
import { expectCurrentUserProfile } from '../../tests/web-pc/fixtures/profile-settings/current-user-profile';

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

async function withPage(body: (page: Page) => Promise<void>) {
  const page = await browser.newPage();
  try { await body(page); }
  finally { await page.close(); }
}

test('a hidden outgoing caption cannot satisfy a visible card caption', () => withPage(async page => {
  await page.setContent(`<article id="outgoing"><div data-testid="message-text"><span hidden>TEST_Отправка</span><time class="metadataFragment__sample">09:10</time></div></article>`);
  await expect(expectOfficeCaption(page.locator('#outgoing'), 'TEST_Отправка')).rejects.toThrow();
}), 15_000);

test('the caption matches the rendered text across spans and ignores hidden and metadata text', () => withPage(async page => {
  await page.setContent(`<article id="outgoing" class="dataContainer__outer"><div data-testid="message-text"><span>TEST_</span><span hidden>скрыто</span><span>Отправка</span><time class="metadataFragment__sample">09:10</time></div></article>`);
  await expectOfficeCaption(page.locator('#outgoing'), 'TEST_Отправка');
}), 15_000);

test.each([
  ['an empty profile', ''],
  ['a different user', '<span>Другой Пользователь</span>'],
  ['a hidden name', '<span hidden>Первый Пользователь</span>'],
  ['a transparent name', '<span style="opacity:0">Первый Пользователь</span>'],
  ['a partially hidden name', '<strong>Первый<span hidden> Пользователь</span></strong>'],
])('the current-user check rejects %s even when the expected name appears outside the user information', (_case, contents) => withPage(async page => {
  await page.setContent(`<aside class="user-profile"><span>Первый Пользователь</span>
    <div class="user-profile__user-info" style="min-height:20px">${contents}</div></aside>`);
  await expect(expectCurrentUserProfile(page.locator('.user-profile__user-info'), 'Первый Пользователь')).rejects.toThrow();
}), 15_000);

test('the profile shows the exact configured name in its user information', () => withPage(async page => {
  await page.setContent(`<aside class="user-profile"><div class="user-profile__user-info">
    <strong>Первый<span> Пользователь</span></strong><span>Онлайн</span>
  </div></aside>`);
  await expectCurrentUserProfile(page.locator('.user-profile__user-info'), 'Первый Пользователь');
}), 15_000);

test.each([
  ['Схема_31.04.2026_09:10:45', 'Схема', 'seconds'],
  ['Презентация_29.02.2026_09:10:45', 'Презентация', 'seconds'],
  ['Документ_29.02.1900_09:10:45', 'Документ', 'seconds'],
  ['Документ_01.12.2026_09:10:60', 'Документ', 'seconds'],
  ['Таблица_01.12.2026_09:60:45', 'Таблица', 'seconds'],
  ['Встреча_29.02.2024_24:00', 'Встреча', 'minutes'],
  ['Встреча_01.01.0000_00:00', 'Встреча', 'minutes'],
] as const)('rejects impossible generated name %s', (value, prefix, precision) => {
  expect(isGeneratedName(value, prefix, precision)).toBe(false);
});

test.each([
  ['Встреча_29.02.2000_23:59', 'Встреча', 'minutes'],
  ['Схема_29.02.2024_00:00:00', 'Схема', 'seconds'],
  ['Документ_31.12.2026_23:59:59', 'Документ', 'seconds'],
] as const)('accepts valid generated name %s', (value, prefix, precision) => {
  expect(isGeneratedName(value, prefix, precision)).toBe(true);
});
