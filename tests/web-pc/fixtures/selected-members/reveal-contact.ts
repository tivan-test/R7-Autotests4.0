import { expect, type Locator } from '@playwright/test';

export async function revealUnfilteredContact(form: Locator, search: Locator, row: Locator, timeout = 20_000) {
  const end = Date.now() + timeout;
  const remaining = () => {
    const time = end - Date.now();
    if (time <= 0) throw Error('Contact was not revealed in the unfiltered list.');
    return time;
  };
  const list = form.getByTestId('contact-list');
  const position = () => list.evaluate(element => ({
    top: element.scrollTop, height: element.scrollHeight, viewport: element.clientHeight,
    mounted: element.querySelectorAll('[data-testid="contact-list-item"]').length,
  }));
  const targetIsRevealed = () => row.evaluateAll(rows => {
    if (rows.length !== 1) return false;
    const bounds = rows[0].getBoundingClientRect();
    const listBounds = rows[0].closest('[data-testid="contact-list"]')?.getBoundingClientRect();
    if (!listBounds || bounds.height <= 0) return false;
    const visibleHeight = Math.min(bounds.bottom, listBounds.bottom, innerHeight) - Math.max(bounds.top, listBounds.top, 0);
    return visibleHeight >= bounds.height / 2;
  });
  await expect(search).toHaveValue('', { timeout });
  await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
  await expect(list).toBeVisible({ timeout: remaining() });
  const initial = await position();
  if (initial.top > 0) {
    await list.hover({ timeout: remaining() });
    await list.page().mouse.wheel(0, -initial.height);
    await expect.poll(async () => (await position()).top, { timeout: remaining() }).toBe(0);
  }
  for (;;) {
    await expect(search).toHaveValue('', { timeout: remaining() });
    await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
    if (await targetIsRevealed()) {
      await expect(row).toHaveCount(1, { timeout: remaining() });
      await expect(row).toBeVisible({ timeout: remaining() });
      await expect(row).toBeInViewport({ ratio: 0.5, timeout: remaining() });
      await expect(search).toHaveValue('', { timeout: remaining() });
      await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
      return;
    }
    const before = await position();
    if (before.viewport <= 0) throw Error('Contact list has no scrollable visible area.');
    await list.hover({ timeout: remaining() });
    await list.page().mouse.wheel(0, Math.max(32, before.viewport * 0.8));
    await expect.poll(async () => {
      const after = await position();
      return await targetIsRevealed() || after.top !== before.top || after.height !== before.height || after.mounted !== before.mounted;
    }, { timeout: Math.min(5_000, remaining()), message: 'Contact list did not advance or reveal the exact contact.' }).toBe(true);
  }
}

export async function expectNoMatchingContacts(form: Locator, timeout = 5_000) {
  await expect(form.getByText('Контакты не найдены', { exact: true })).toBeVisible({ timeout });
  await expect(form.getByTestId('contact-list-item')).toHaveCount(0, { timeout });
}
