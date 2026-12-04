// Источник: Ввод ручных tests, строка 9d9e84d3-72bb-4991-b4f8-57f68b16e5ad
// Редакция: ed30e19651a0d1008042c0d99e4a8c2f0d1f3ec28dba28bc6da9898cba415331
import { messageSearch } from '../fixtures/group-notifications/group-management';
import { readHistory } from '../fixtures/chat-dialogs/empty-draft';
import { expect, test } from '@playwright/test';
import { withPair } from '../fixtures/calls-and-stickers/call';
import { withNewText, secondChat } from '../fixtures/personal-messages/private-text';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';
import { openPeerChatAtLatest } from '../fixtures/chat-dialogs/latest-history';

test('RG-0244 Проверить смену отметки после прочтения', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page, browser, baseURL }, testInfo) => {
  if (!baseURL) throw Error('Не задан адрес тестового стенда.');
  await withPair(browser, page, async peer => {
    await peer.goto('/contacts');
    await expect(peer.getByTestId('users-search-input')).toBeVisible();
    const transport = observeOwnSends(page);
    const { chat: latest } = await openPeerChatAtLatest(page, new URL(baseURL).origin);
    const chat = { ...latest, transport };
    await withNewText(chat, testInfo, async f => {
      const sent = await f.send();
      const menu = page.getByTestId('context-menu').filter({ visible: true });
      await sent.getByTestId('message-bubble').click({ button: 'right' });
      const unread = menu.getByText(/^\s*Ещ[её] не прочитано собеседником\s*$/);
      await expect(unread).toBeVisible();
      const previous = (await unread.innerText()).trim();
      await chat.input.click();
      await test.step('1. П2 открыть чат с П1 и прочитать это сообщение.', async () => {
        const expectedId = await sent.getAttribute('id');
        const diagnostics: { list:boolean; size:number; sameId:boolean; sameText:boolean; exactRoom:boolean }[] = [];
        const read = new Set<Promise<void>>();
        if (process.env.R7_DRAFT_EVIDENCE) peer.on('response',response => {
          const path = new URL(response.url()).pathname;
          const list = path.match(/\/message\/list\/([^/]+)\/[^/]+\/[^/]+$/);
          if ((!list && !path.endsWith('/message/search')) || !response.ok() || response.request().method() !== 'GET') return;
          read.add(response.json().then(data => {
            const root = data?.data ?? data;
            const raw = root?.messages ?? root?.list ?? root?.foundMessages ?? [];
            const records = Array.isArray(raw) ? raw : [];
            diagnostics.push({list:!!list,size:records.length,sameId:records.some(r=>r?._id===expectedId),
              sameText:records.some(r=>r?.message===f.text),exactRoom:!!list && records.some(r=>r?.roomID===decodeURIComponent(list[1]))});
          }).catch(()=>{}));
        });
        const recipient = await secondChat(peer);
        const received = f.identity.incoming(recipient.history);
        await readHistory(recipient);
        if (!(await received.isVisible())) {
          const search = messageSearch(peer);
          await search.open.click();
          await search.search(f.text);
          const hit = search.rows.filter({hasText:f.text});
          try {
            await expect(hit).toHaveCount(1);
            await hit.click();
          } finally {
            if (process.env.R7_DRAFT_EVIDENCE) {
              await Promise.all(read);
              console.log('W08_WRITE_DOM ' + JSON.stringify({recipientDelivery:diagnostics}));
            }
          }
        }
        await expect(received).toHaveClass(/\bincoming__/);
        await expect(received.getByTestId('message-text')).toBeVisible();
        await expect(received.getByTestId('message-text')).toContainText(f.text);
        // The menu captures a label when opened; finish observing the read receipt first.
        const readMark = sent.getByTestId('message-status-read').filter({ visible: true });
        await expect(readMark).toBeVisible();
        await expect(readMark).toHaveAttribute('data-state', 'read');
      });
      await test.step('2. П1 снова открыть меню того же сообщения.', async () => {
        await sent.getByTestId('message-bubble').click({ button: 'right' });
        // Ожидание 1: После шага 2 в меню отображается «Прочитано собеседником».
        await expect(menu.getByText('Прочитано собеседником', { exact: true })).toBeVisible();
        await expect(menu.getByText(previous, { exact: true })).toBeHidden();
      });
    });
  });
});
