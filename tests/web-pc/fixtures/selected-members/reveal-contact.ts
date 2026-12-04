import { expect, type Locator } from '@playwright/test';

export async function revealUnfilteredContact(form: Locator, search: Locator, expectedName: string, timeout = 20_000) {
  const list = form.getByTestId('contact-list');
  const name = list.getByTestId('contact-list-item').getByTestId('participant-title').getByText(expectedName, { exact: true });
  const end = Date.now() + timeout;
  const remaining = () => {
    const time = end - Date.now();
    if (time <= 0) throw Error('Contact was not revealed in the unfiltered list.');
    return time;
  };
  // Use the browser's clipping calculation for both scrolling and acceptance.
  const observe = async (locator: Locator) => {
    for (;;) {
      const value = await locator.evaluateAll(async (nodes, wait) => {
        if (nodes.length !== 1) return null;
        const node = nodes[0];
        return new Promise<{
          ratio: number; readable: boolean; uncovered: boolean;
          bounds: { x: number; y: number; width: number; height: number };
          visible: { x: number; y: number; width: number; height: number };
        } | 'changed'>((resolve, reject) => {
          const timer = setTimeout(() => { observer.disconnect(); reject(Error('Contact observation timed out.')); }, wait);
          const observer = new IntersectionObserver(([entry]) => {
            clearTimeout(timer); observer.disconnect();
            if (!node.isConnected || entry.boundingClientRect.width <= 0 || entry.boundingClientRect.height <= 0) {
              resolve('changed');
              return;
            }
            const rect = (value: DOMRectReadOnly) => ({ x: value.x, y: value.y, width: value.width, height: value.height });
            const area = entry.intersectionRect, style = getComputedStyle(node);
            const hit = document.elementFromPoint(area.x + area.width / 2, area.y + area.height / 2);
            const row = node.closest('[data-testid="contact-list-item"]');
            resolve({ ratio: entry.intersectionRatio, bounds: rect(entry.boundingClientRect), visible: rect(entry.intersectionRect),
              uncovered: area.width > 0 && area.height > 0 && (node.contains(hit) || !!hit && !!row && row.contains(hit) && hit.contains(node)),
              readable: (style.overflowX === 'visible' || node.scrollWidth <= node.clientWidth) &&
                (style.overflowY === 'visible' || node.scrollHeight <= node.clientHeight) });
          });
          observer.observe(node);
        });
      }, Math.min(1_000, remaining()));
      if (value !== 'changed') return value;
    }
  };
  const revealed = (value: Awaited<ReturnType<typeof observe>>) => !!value && value.ratio >= 0.99 && value.readable && value.uncovered;
  const position = () => list.evaluateAll(nodes => {
    if (nodes.length !== 1) throw Error('The exact contact list is unavailable.');
    const element = nodes[0];
    return { top: element.scrollTop, height: element.scrollHeight, mounted: element.querySelectorAll('[data-testid="contact-list-item"]').length };
  });
  const wheel = async (delta: number, region: NonNullable<Awaited<ReturnType<typeof observe>>>) => {
    const point = { x: region.visible.x + region.visible.width / 2, y: region.visible.y + region.visible.height / 2 };
    const hit = await list.evaluateAll((nodes, p) => nodes.length === 1 && nodes[0].contains(document.elementFromPoint(p.x, p.y)), point);
    if (!hit) throw Error('The visible contact list is covered.');
    await list.page().mouse.move(point.x, point.y);
    await list.page().mouse.wheel(0, delta);
  };
  const visibleList = async () => {
    const region = await observe(list);
    if (!region || region.visible.width <= 0 || region.visible.height <= 0) throw Error('Contact list has no visible area.');
    return region;
  };
  await expect(search).toHaveValue('', { timeout: remaining() });
  await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
  await expect(list).toBeVisible({ timeout: remaining() });
  const initial = await position();
  if (initial.top > 0) {
    await wheel(-initial.height, await visibleList());
    await expect.poll(async () => (await position()).top, { timeout: remaining() }).toBe(0);
  }
  for (;;) {
    await expect(search).toHaveValue('', { timeout: remaining() });
    await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
    const target = await observe(name);
    if (revealed(target)) {
      await expect(name).toHaveCount(1, { timeout: remaining() });
      await expect(name).toBeVisible({ timeout: remaining() });
      await expect(name).toBeInViewport({ ratio: 0.99, timeout: remaining() });
      await expect(search).toHaveValue('', { timeout: remaining() });
      await expect(form.getByTestId('chip-item')).toHaveCount(0, { timeout: remaining() });
      return;
    }
    const before = await position(), region = await visibleList();
    if (target && (!target.readable || target.bounds.height > region.visible.height + 1 || target.bounds.width > region.visible.width + 1))
      throw Error('The exact contact name cannot be displayed in full.');
    const step = Math.max(1, region.visible.height / 2);
    const offset = target ? target.bounds.y + target.bounds.height / 2 - region.visible.y - region.visible.height / 2 : step;
    await wheel(offset === 0 ? step : Math.sign(offset) * Math.min(step, Math.abs(offset)), region);
    await expect.poll(async () => {
      const current = await observe(name), after = await position();
      return revealed(current) || !!current !== !!target || after.top !== before.top || after.height !== before.height || after.mounted !== before.mounted;
    }, { timeout: Math.min(5_000, remaining()), message: 'Contact list did not advance or reveal the exact contact.' }).toBe(true);
  }
}

export async function expectNoMatchingContacts(form: Locator, timeout = 5_000) {
  await expect(form.getByText('Контакты не найдены', { exact: true })).toBeVisible({ timeout });
  await expect(form.getByTestId('contact-list-item')).toHaveCount(0, { timeout });
}
