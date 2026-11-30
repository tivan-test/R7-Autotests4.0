import { expect, test } from 'bun:test';
import { chromium, firefox, webkit } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { copyInvitationAddress, withLocalEditor } from '../../tests/web-pc/fixtures/group-invitations/native-clipboard-editor';
import { originalAvatar } from '../../tests/web-pc/fixtures/group-details/wizard-media';

const engines = { chromium, firefox, webkit };
const groupUrl = 'https://clipboard.invalid/group';
const address = 'https://clipboard.invalid/join/current';

for (const id of coreBrowserIds) {
  test(`CLIP-INVITE ${id}: an absent copy control leaves a stale paste, then the restored control copies the current link`, async () => {
    const profile = browserProfile(id, {});
    const browser = await engines[profile.engine].launch({ channel: profile.channel });
    try {
      const context = await browser.newContext();
      try {
        const pasted: string[] = [];
        await context.exposeBinding('recordClipboardPaste', (_source, value: string) => {
          pasted.push(value);
        });
        await context.addInitScript(() => {
          const recordClipboardPaste = (window as unknown as {
            recordClipboardPaste(value: string): Promise<void>;
          }).recordClipboardPaste;
          document.addEventListener('input', event => {
            if (event instanceof InputEvent && event.isTrusted && event.inputType === 'insertFromPaste' &&
                event.target instanceof HTMLTextAreaElement) {
              void recordClipboardPaste(event.target.value);
            }
          });
        });
        await context.route('**/*', route => route.request().url() === groupUrl ?
          route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: `<!doctype html><meta charset="utf-8"><output data-testid="invitation-address">${address}</output>
              <button onclick="navigator.clipboard.writeText(document.querySelector('output').textContent)">Копировать ссылку</button>
              <template id="removed-control"></template>`,
          }) : route.abort());

        const page = await context.newPage();
        await page.goto(groupUrl);
        const displayed = await page.getByTestId('invitation-address').innerText();
        expect(displayed).toBe(address);
        const copy = page.getByRole('button', { name: 'Копировать ссылку' });
        expect(await copy.count()).toBe(1);
        const performCopy = async () => {
          if (await copy.isVisible()) await copy.click();
        };

        await copy.evaluate(button => document.querySelector('template')!.content.append(button));
        expect(await copy.count()).toBe(0);

        let failure: Error | undefined;
        try {
          await copyInvitationAddress(page, displayed, performCopy);
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          failure = error;
        }
        expect(failure?.message).toContain('В буфере полная ссылка');
        const [sentinel, ...stale] = pasted.splice(0);
        expect(sentinel).toMatch(/^TEST_Буфер_/u);
        expect(stale.length).toBeGreaterThan(0);
        expect(stale.every(value => value === sentinel)).toBe(true);

        await page.locator('template').evaluate(template => template.after((template as HTMLTemplateElement).content));
        expect(await copy.count()).toBe(1);
        expect(await copyInvitationAddress(page, displayed, performCopy)).toBe(address);
        expect(pasted.at(-1)).toBe(address);

        await withLocalEditor(page, async sink => {
          await sink.editor.fill(displayed + '\n');
          await page.bringToFront();
          await copy.click();
          await sink.editor.press('ControlOrMeta+End');
          expect(await sink.paste()).toBe(address + '\n' + address);
        });
      } finally {
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }, 60_000);
}

for (const id of coreBrowserIds) {
  test(`NATIVE-AVATAR-FILTER ${id}: installing the text avatar rejects the original-camera check`, async () => {
    const profile = browserProfile(id, {});
    const browser = await engines[profile.engine].launch({ channel: profile.channel });
    try {
      const page = await browser.newPage();
      await page.setContent(`<form><input aria-label="Group name"><label class="group-settings__avatar">
        <svg width="32" height="32" aria-label="Camera"><circle cx="16" cy="16" r="8"/></svg>
        <span class="js-group-image">z-probe.txt</span></label></form>`);
      const form = page.locator('form');
      const name = page.getByRole('textbox', { name: 'Group name' });
      expect(await name.isEditable()).toBe(true);
      await expect(originalAvatar(form)).rejects.toThrow();
      await page.getByText('z-probe.txt').evaluate(node => { node.setAttribute('hidden', ''); });
      await originalAvatar(form);
      expect(await name.isEditable()).toBe(true);
    } finally { await browser.close(); }
  }, 30_000);
}
