// Источник: Ввод ручных tests, строка 901dddaf-3a81-498d-8e27-08db36bbe256
// Редакция: e8303c88d83f842039d78ceb05ef5e9085c78a5f0716d23f2cd1c214026948df
import { expect, test } from '@playwright/test';
import { observeOwnSends } from '../fixtures/chat-map/confirmed-message';
import { channelTile, openChannel, postBubble, withOwnedChannel, writePost } from '../fixtures/channels/published-channel';

test('SM-0074 Текст публикации на строке канала у подписчика', {
  tag: ['@smoke', '@accounts-2'],
}, async ({ page, browser }, testInfo) => {
  const confirmedSend=observeOwnSends(page);
  await withOwnedChannel(browser,page,testInfo,true,async (channel,second) => {
    await channel.submit();
    await channel.closeInvite();
    await openChannel(page,channel.name);
    await channel.checkMembers();
    await second.goto('/chats');
    const name=channel.name;
    const tile=channelTile(second,name);
    await expect(tile).toBeVisible();
    await expect(tile).not.toHaveAttribute('data-state','active');
    const text='TEST_Анонс_'+crypto.randomUUID();
    const ids:string[]=[];
    await confirmedSend(async()=>{ await writePost(page,text); }, id=>{ids.push(id);});
    expect(ids).toHaveLength(1);
    await page.goto('/chats');
    await openChannel(page,name);
    await expect(postBubble(page,text)).toBeVisible();
    await test.step('1. На П2 найти этот канал в списке «Чаты».', async () => {
      await expect(tile.getByTestId('chat-name')).toHaveText(name);
    });
    await test.step('2. Посмотреть строку, оставив канал закрытым.', async () => {
      await expect(tile).not.toHaveAttribute('data-state', 'active');
      // Ожидание 1: После шага 2 под названием канала у П2 отображается текст только что опубликованного анонса.
      await expect(tile.getByTestId('message-preview-text')).toBeVisible();
      try {
        await expect(tile.getByTestId('message-preview-text')).toHaveText(text);
      } catch (error) {
        await testInfo.attach('П2 — строка подписанного канала до очистки',{body:await tile.screenshot(),contentType:'image/png'});
        throw error;
      }
      await expect(tile).not.toHaveAttribute('data-state', 'active');
    });
  });
});
