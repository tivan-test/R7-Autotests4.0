import { expect, type Locator, type Page } from '@playwright/test';
import { openFileChooser } from '../message-composer/file-chooser';

export async function cancelBrowserChooser(page: Page, option: Locator) {
  // Chromium присылает доверенное событие cancel при отмене. setFiles([]) вызывает input/change.
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Page.enable', { enableFileChooserOpenedEvent: true });
    await session.send('Page.setInterceptFileChooserDialog', { enabled: true, cancel: true });
    const observer = await page.evaluateHandle(() => {
      const cancelled = new WeakSet<EventTarget>();
      const onCancel = (event: Event) => {
        const input = event.target;
        if (event.isTrusted && input instanceof HTMLInputElement && input.type === 'file' && input.files?.length === 0) {
          cancelled.add(input);
        }
      };
      window.addEventListener('cancel', onCancel, true);
      return { cancelled, stop: () => window.removeEventListener('cancel', onCancel, true) };
    });
    try {
      const chooser = await openFileChooser(page, option);
      expect(chooser.page()).toBe(page);
      const field = chooser.element();
      await expect.poll(() => observer.evaluate((events, input) => events.cancelled.has(input), field),
        { message: 'Браузер отменил именно открытый выбор файла без передачи вложения' }).toBe(true);
    } finally {
      await observer.evaluate(state => state.stop());
      await observer.dispose();
    }
  } finally {
    await session.detach();
  }
}
